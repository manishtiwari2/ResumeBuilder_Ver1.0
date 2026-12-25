import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

const ENV_KEY = "env-test-key-0123456789abcdef";
const USER_KEY = "user-test-key-0123456789abcdef";
const USER_KEY_2 = "user-test-key-2-fedcba9876543210";

const state = {
  session: null,
  userRows: [],
  queries: [],
  fetchCalls: [],
};
globalThis.__IMPROVE_TEST_STATE__ = state;

const projectRoot = process.cwd();
const routeUrl = pathToFileURL(
  path.resolve(projectRoot, "app/api/ai/improve/route.ts"),
).href;
const errorHelperUrl = pathToFileURL(
  path.resolve(projectRoot, "app/lib/error.ts"),
).href;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next-auth") {
      return { url: "virtual:next-auth", shortCircuit: true };
    }
    if (specifier === "next/server") {
      return { url: "virtual:next-server", shortCircuit: true };
    }
    if (specifier === "@/auth") {
      return { url: "virtual:auth-options", shortCircuit: true };
    }
    if (specifier === "@/lib/prisma") {
      return { url: "virtual:prisma", shortCircuit: true };
    }
    if (specifier === "@/lib/error") {
      return { url: errorHelperUrl, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === "virtual:next-auth") {
      return {
        format: "module",
        shortCircuit: true,
        source: `
          export async function getServerSession() {
            return globalThis.__IMPROVE_TEST_STATE__.session;
          }
        `,
      };
    }
    if (url === "virtual:next-server") {
      return {
        format: "module",
        shortCircuit: true,
        source: `
          export const NextResponse = {
            json(body, init = {}) {
              const headers = new Headers(init.headers ?? {});
              headers.set("content-type", "application/json");
              return new Response(JSON.stringify(body), {
                status: init.status ?? 200,
                headers,
              });
            },
          };
        `,
      };
    }
    if (url === "virtual:auth-options") {
      return {
        format: "module",
        shortCircuit: true,
        source: `export const authOptions = {};`,
      };
    }
    if (url === "virtual:prisma") {
      return {
        format: "module",
        shortCircuit: true,
        source: `
          export const prisma = {
            async $queryRaw(strings, ...values) {
              const state = globalThis.__IMPROVE_TEST_STATE__;
              const query = { sql: strings.join("?"), values };
              state.queries.push(query);
              return typeof state.userRows === "function"
                ? state.userRows(query)
                : state.userRows;
            },
            async $executeRaw() {
              return 0;
            },
          };
        `,
      };
    }
    return nextLoad(url, context);
  },
});

const { POST } = await import(routeUrl);

const originalFetch = globalThis.fetch;
const originalConsoleError = console.error;
const originalConsoleWarn = console.warn;
const originalEnvKey = process.env.GEMINI_API_KEY;
let capturedLogs = [];

function resetState() {
  state.session = { user: { id: "user-1", email: "tester@example.com" } };
  state.userRows = [
    {
      id: "user-1",
      email: "tester@example.com",
      customGeminiApiKey: null,
    },
  ];
  state.queries = [];
  state.fetchCalls = [];
  capturedLogs = [];
  delete process.env.GEMINI_API_KEY;
}

function installGeminiFetch({
  status = 200,
  text = "Improved resume content.",
  errorMessage = "Gemini request failed.",
} = {}) {
  globalThis.fetch = async (url, init = {}) => {
    const headers = new Headers(init.headers ?? {});
    state.fetchCalls.push({
      url: String(url),
      method: init.method,
      apiKey: headers.get("x-goog-api-key"),
      body: init.body,
    });

    if (status >= 400) {
      return new Response(JSON.stringify({ error: { message: errorMessage } }), {
        status,
        headers: { "content-type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text }] } }],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };
}

function makeRequest(body, raw = false) {
  return new Request("http://localhost/api/ai/improve", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: raw ? body : JSON.stringify(body),
  });
}

const validText = "Built a production API with Next.js and PostgreSQL.";
const validPayload = {
  text: validText,
  section: "summary",
  jobTitle: "Backend Engineer",
};

function logsContainKey(key) {
  return capturedLogs
    .map((parts) => parts.map((part) => String(part)).join(" "))
    .join("\n")
    .includes(key);
}

test.beforeEach(() => {
  resetState();
  console.error = (...parts) => {
    capturedLogs.push(parts);
  };
  console.warn = (...parts) => {
    capturedLogs.push(parts);
  };
});

test.after(() => {
  globalThis.fetch = originalFetch;
  console.error = originalConsoleError;
  console.warn = originalConsoleWarn;
  if (originalEnvKey === undefined) {
    delete process.env.GEMINI_API_KEY;
  } else {
    process.env.GEMINI_API_KEY = originalEnvKey;
  }
});

test("malformed JSON returns HTTP 400 and does not call Gemini", async () => {
  process.env.GEMINI_API_KEY = ENV_KEY;
  installGeminiFetch();

  const response = await POST(makeRequest("{invalid-json", true));
  const body = await response.json();

  assert.equal(response.status, 400, "expected HTTP 400 for malformed JSON");
  assert.equal(body.success, false);
  assert.equal(typeof body.message, "string");
  assert.equal(body.message.length > 0, true);
  assert.equal(state.fetchCalls.length, 0, "Gemini must not be called");
});

test("invalid payloads return HTTP 400 before calling Gemini", async () => {
  process.env.GEMINI_API_KEY = ENV_KEY;
  installGeminiFetch();

  const invalidPayloads = [
    ["null body", null],
    ["array body", []],
    ["primitive string body", "not-an-object"],
    ["empty object", {}],
    ["missing text", { section: "summary" }],
    ["empty text", { text: "", section: "summary" }],
    ["short text", { text: "too short", section: "summary" }],
    ["missing section", { text: validText }],
    ["invalid section", { text: validText, section: "unknown" }],
    [
      "wrong text type",
      { text: 123456789012345, section: "summary" },
    ],
    [
      "wrong jobTitle type",
      { text: validText, section: "summary", jobTitle: 42 },
    ],
    [
      "jobTitle too long",
      { text: validText, section: "summary", jobTitle: "a".repeat(121) },
    ],
  ];

  for (const [name, payload] of invalidPayloads) {
    state.fetchCalls = [];
    const response = await POST(makeRequest(payload));
    const body = await response.json();

    assert.equal(response.status, 400, `expected HTTP 400 for ${name}`);
    assert.equal(body.success, false, `expected success:false for ${name}`);
    assert.equal(
      typeof body.message === "string" && body.message.length > 0,
      true,
      `expected helpful message for ${name}`,
    );
    assert.equal(
      state.fetchCalls.length,
      0,
      `Gemini must not be called for ${name}`,
    );
  }
});

test("saved customGeminiApiKey takes priority over GEMINI_API_KEY without leaking across requests", async () => {
  process.env.GEMINI_API_KEY = ENV_KEY;
  installGeminiFetch();

  const envBefore = process.env.GEMINI_API_KEY;

  state.userRows = [
    {
      id: "user-1",
      email: "tester@example.com",
      customGeminiApiKey: `  ${USER_KEY}  `,
    },
  ];

  const firstResponse = await POST(makeRequest(validPayload));
  assert.equal(firstResponse.status, 200);
  assert.equal(state.fetchCalls.length, 1);
  assert.equal(
    state.fetchCalls[0]?.apiKey === USER_KEY,
    true,
    "saved user key should be sent to Gemini, not the server key",
  );
  assert.equal(
    state.fetchCalls[0]?.apiKey === ENV_KEY,
    false,
    "server key must not be used when a user key is saved",
  );
  assert.equal(
    process.env.GEMINI_API_KEY === envBefore,
    true,
    "server environment key must not be mutated",
  );

  state.fetchCalls = [];
  state.userRows = [
    {
      id: "user-1",
      email: "tester@example.com",
      customGeminiApiKey: USER_KEY_2,
    },
  ];

  const secondResponse = await POST(makeRequest(validPayload));
  assert.equal(secondResponse.status, 200);
  assert.equal(state.fetchCalls.length, 1);
  assert.equal(
    state.fetchCalls[0]?.apiKey === USER_KEY_2,
    true,
    "second request should use only its own saved user key",
  );
  assert.equal(
    state.fetchCalls[0]?.apiKey === USER_KEY,
    false,
    "previous request key must not leak into the next request",
  );
});

test("falls back to GEMINI_API_KEY when saved user key is absent or blank", async () => {
  process.env.GEMINI_API_KEY = ENV_KEY;
  installGeminiFetch();

  const savedKeyValues = [null, "", "   "];

  for (const savedKey of savedKeyValues) {
    state.fetchCalls = [];
    state.userRows = [
      {
        id: "user-1",
        email: "tester@example.com",
        customGeminiApiKey: savedKey,
      },
    ];

    const response = await POST(makeRequest(validPayload));
    assert.equal(response.status, 200);
    assert.equal(state.fetchCalls.length, 1);
    assert.equal(
      state.fetchCalls[0]?.apiKey === ENV_KEY,
      true,
      "server key should be used when the saved user key is absent or blank",
    );
  }
});

test("returns matching 503 error when neither custom nor server key is available", async () => {
  installGeminiFetch();

  const savedKeyValues = [null, "", "   "];

  for (const savedKey of savedKeyValues) {
    state.fetchCalls = [];
    state.userRows = [
      {
        id: "user-1",
        email: "tester@example.com",
        customGeminiApiKey: savedKey,
      },
    ];

    const response = await POST(makeRequest(validPayload));
    const body = await response.json();

    assert.equal(response.status, 503);
    assert.equal(body.success, false);
    assert.equal(
      body.message,
      "No Gemini API key available. Please add your Gemini API key in the upgrade modal.",
    );
    assert.equal(state.fetchCalls.length, 0);
  }
});

test("API keys never appear in responses, error messages, or logs", async () => {
  process.env.GEMINI_API_KEY = ENV_KEY;
  state.userRows = [
    {
      id: "user-1",
      email: "tester@example.com",
      customGeminiApiKey: USER_KEY,
    },
  ];

  installGeminiFetch({ text: "Improved resume content." });
  const successResponse = await POST(makeRequest(validPayload));
  const successBodyText = JSON.stringify(await successResponse.json());

  assert.equal(successResponse.status, 200);
  assert.equal(successBodyText.includes(USER_KEY), false);
  assert.equal(successBodyText.includes(ENV_KEY), false);
  assert.equal(logsContainKey(USER_KEY), false);
  assert.equal(logsContainKey(ENV_KEY), false);

  installGeminiFetch({
    status: 401,
    errorMessage: "API key not valid. Please pass a valid API key.",
  });
  const errorResponse = await POST(makeRequest(validPayload));
  const errorBodyText = JSON.stringify(await errorResponse.json());

  assert.equal(errorBodyText.includes(USER_KEY), false);
  assert.equal(errorBodyText.includes(ENV_KEY), false);
  assert.equal(logsContainKey(USER_KEY), false);
  assert.equal(logsContainKey(ENV_KEY), false);
});

test("valid request preserves existing success response shape", async () => {
  process.env.GEMINI_API_KEY = ENV_KEY;
  installGeminiFetch({ text: "Improved professional summary." });

  const response = await POST(makeRequest(validPayload));
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body, {
    success: true,
    improvedText: "Improved professional summary.",
  });
});
