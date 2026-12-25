import { randomInt } from "node:crypto";

import { prisma } from "@/lib/prisma";

const OTP_LIFETIME_MS = 10 * 60 * 1000;
const OTP_WINDOW_MS = 60 * 60 * 1000;

export const OTP_COOLDOWN_MS = 60 * 1000;
export const MAX_OTPS_PER_WINDOW = 5;
export const MAX_OTP_ATTEMPTS = 5;

type OtpResult = "valid" | "invalid" | "expired" | "locked";

/**
 * Creates a new code for the email, or returns how long to wait first.
 * Older codes stay in the table for the hourly limit, but only the newest
 * one can be used.
 */
export async function createOtp(email: string) {
  return prisma.$transaction(async (tx) => {
    // Stops parallel requests for one email from all passing the limit.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${email}))`;

    const now = Date.now();

    await tx.passwordResetOtp.deleteMany({
      where: { email, createdAt: { lte: new Date(now - OTP_WINDOW_MS) } },
    });

    const recentOtps = await tx.passwordResetOtp.findMany({
      where: { email },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });

    let waitUntil = 0;

    if (recentOtps.length > 0) {
      waitUntil = recentOtps[0].createdAt.getTime() + OTP_COOLDOWN_MS;
    }

    if (recentOtps.length >= MAX_OTPS_PER_WINDOW) {
      const oldestCounted = recentOtps[MAX_OTPS_PER_WINDOW - 1];
      waitUntil = Math.max(
        waitUntil,
        oldestCounted.createdAt.getTime() + OTP_WINDOW_MS,
      );
    }

    if (waitUntil > now) {
      return {
        ok: false as const,
        retryAfterSeconds: Math.ceil((waitUntil - now) / 1000),
      };
    }

    const otp = randomInt(100000, 1000000).toString();
    const { id } = await tx.passwordResetOtp.create({
      data: {
        email,
        otp,
        createdAt: new Date(now),
        expiresAt: new Date(now + OTP_LIFETIME_MS),
      },
      select: { id: true },
    });

    return { ok: true as const, id, otp };
  });
}

/** Removes a code that could not be emailed, so the user can retry at once. */
export async function discardOtp(id: string) {
  await prisma.passwordResetOtp.deleteMany({ where: { id } });
}

export async function checkOtp(email: string, otp: string): Promise<OtpResult> {
  const record = await prisma.passwordResetOtp.findFirst({
    where: { email },
    orderBy: { createdAt: "desc" },
  });

  if (!record) {
    return "invalid";
  }

  if (new Date() > record.expiresAt) {
    return "expired";
  }

  // Count the try before comparing, so parallel guesses cannot pass the limit.
  const claimed = await prisma.passwordResetOtp.updateMany({
    where: { id: record.id, attempts: { lt: MAX_OTP_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
  });

  if (claimed.count === 0) {
    return "locked";
  }

  if (record.otp !== otp) {
    return "invalid";
  }

  // Only wrong tries count: the reset flow checks a correct code twice.
  await prisma.passwordResetOtp.updateMany({
    where: { id: record.id },
    data: { attempts: { decrement: 1 } },
  });

  return "valid";
}
