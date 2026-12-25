import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import path from "node:path";
import { beforeEach, describe, it } from "node:test";
import { pathToFileURL } from "node:url";

const EMAIL = "user@example.test";
const db = { user: null, otps: [] };

const matches = (row, where) =>
  Object.entries(where).every(([key, rule]) => {
    if (rule === null || typeof rule !== "object") return row[key] === rule;
    if ("lt" in rule) return row[key] < rule.lt;
    return row[key] <= rule.lte;
  });

const newestFirst = (where) =>
  db.otps
    .filter((row) => matches(row, where))
    .sort((a, b) => b.createdAt - a.createdAt);

const prisma = {
  $transaction: (run) => run(prisma),
  $executeRaw: async () => 0,
  $queryRaw: async () => (db.user ? [db.user] : []),
  user: {
    findUnique: async ({ where }) =>
      db.user?.id === where.id ? { ...db.user } : null,
    update: async ({ data }) => {
      db.user.password = data.password;
      db.user.tokenVersion += data.tokenVersion.increment;
    },
  },
  passwordResetOtp: {
    findFirst: async ({ where }) => {
      const [row] = newestFirst(where);
      return row ? { ...row } : null;
    },
    findMany: async ({ where }) => newestFirst(where),
    create: async ({ data }) => {
      const row = { id: `otp-${db.otps.length}`, attempts: 0, ...data };
      db.otps.push(row);
      return row;
    },
    deleteMany: async ({ where }) => {
      db.otps = db.otps.filter((row) => !matches(row, where));
    },
    updateMany: async ({ where, data }) => {
      const rows = newestFirst(where);
      const { increment = 0, decrement = 0 } = data.attempts;
      for (const row of rows) row.attempts += increment - decrement;
      return { count: rows.length };
    },
  },
};
globalThis.__AUTH_TEST_PRISMA__ = prisma;

const virtualModules = {
  "@/lib/prisma": "export const prisma = globalThis.__AUTH_TEST_PRISMA__;",
  "next/server": `export class NextResponse extends Response {
    static json(body, init) { return Response.json(body, init); }
  }`,
  "next-auth/providers/credentials": "export default (options) => options;",
  "next-auth/providers/google": "export default (options) => options;",
};
const fileUrl = (file) => pathToFileURL(path.resolve(file)).href;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier in virtualModules) {
      return { url: `virtual:${specifier}`, shortCircuit: true };
    }
    if (specifier.startsWith("@/lib/")) {
      return {
        url: fileUrl(`src/${specifier.slice(2)}.ts`),
        shortCircuit: true,
      };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith("virtual:")) {
      return {
        format: "module",
        shortCircuit: true,
        source: virtualModules[url.slice("virtual:".length)],
      };
    }
    return nextLoad(url, context);
  },
});

const { authOptions } = await import(fileUrl("src/auth.ts"));
const { checkOtp, createOtp, discardOtp, MAX_OTP_ATTEMPTS } = await import(
  fileUrl("src/lib/otp.ts")
);
const { POST: resetPassword } = await import(
  fileUrl("app/api/auth/reset-password/route.ts")
);

const wrongCode = (otp) => (otp === "111111" ? "222222" : "111111");
const signIn = () =>
  authOptions.callbacks.jwt({ token: {}, user: { id: "u1", email: EMAIL } });
const readSession = (token) => authOptions.callbacks.jwt({ token });
const postReset = (otp) =>
  resetPassword(
    new Request("http://localhost/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ email: EMAIL, otp, newPassword: "new-password-1" }),
    }),
  );

beforeEach(() => {
  db.user = { id: "u1", email: EMAIL, password: "old", tokenVersion: 0 };
  db.otps = [];
});

describe("session revocation", () => {
  it("ends old sessions after a password reset and allows new ones", async () => {
    const oldToken = await signIn();
    await readSession(oldToken);

    const { otp } = await createOtp(EMAIL);
    assert.equal((await postReset(otp)).status, 200);

    await assert.rejects(readSession(oldToken));
    await readSession(await signIn());
  });

  it("keeps the session when the reset fails", async () => {
    const token = await signIn();
    const { otp } = await createOtp(EMAIL);

    assert.equal((await postReset(wrongCode(otp))).status, 400);
    await readSession(token);
  });

  it("accepts tokens made before tokenVersion until the first reset", async () => {
    await readSession({ id: "u1" });
    db.user.tokenVersion = 1;
    await assert.rejects(readSession({ id: "u1" }));
  });

  it("rejects tokens of deleted users", async () => {
    const token = await signIn();
    db.user = null;
    await assert.rejects(readSession(token));
  });
});

describe("OTP attempts", () => {
  it("locks the code after too many wrong tries", async () => {
    const { otp } = await createOtp(EMAIL);

    for (let i = 0; i < MAX_OTP_ATTEMPTS; i += 1) {
      assert.equal(await checkOtp(EMAIL, wrongCode(otp)), "invalid");
    }

    assert.equal(await checkOtp(EMAIL, otp), "locked");
    assert.equal((await postReset(otp)).status, 429);
    assert.equal(db.user.password, "old");
  });

  it("does not count correct tries", async () => {
    const { otp } = await createOtp(EMAIL);

    for (let i = 0; i < MAX_OTP_ATTEMPTS + 1; i += 1) {
      assert.equal(await checkOtp(EMAIL, otp), "valid");
    }
  });

  it("rejects expired and missing codes", async () => {
    assert.equal(await checkOtp(EMAIL, "111111"), "invalid");
    const { otp } = await createOtp(EMAIL);
    db.otps[0].expiresAt = new Date(Date.now() - 1);
    assert.equal(await checkOtp(EMAIL, otp), "expired");
  });
});

describe("OTP requests", () => {
  it("needs a cooldown before the next code", async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
    const first = await createOtp(EMAIL);

    assert.deepEqual(await createOtp(EMAIL), {
      ok: false,
      retryAfterSeconds: 60,
    });

    t.mock.timers.tick(60_000);
    const second = await createOtp(EMAIL);
    assert.equal(second.ok, true);
    assert.equal(await checkOtp(EMAIL, second.otp), "valid");
    if (first.otp !== second.otp) {
      assert.equal(await checkOtp(EMAIL, first.otp), "invalid");
    }
  });

  it("allows 5 codes per hour", async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: Date.now() });

    for (let i = 0; i < 5; i += 1) {
      assert.equal((await createOtp(EMAIL)).ok, true);
      t.mock.timers.tick(60_000);
    }

    assert.deepEqual(await createOtp(EMAIL), {
      ok: false,
      retryAfterSeconds: 55 * 60,
    });
    t.mock.timers.tick(55 * 60_000);
    assert.equal((await createOtp(EMAIL)).ok, true);
  });

  it("allows a retry at once when the email was not sent", async () => {
    const { id } = await createOtp(EMAIL);
    await discardOtp(id);
    assert.equal((await createOtp(EMAIL)).ok, true);
  });
});
