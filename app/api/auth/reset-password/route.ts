import { NextResponse } from "next/server";
import { hash } from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkOtp } from "@/lib/otp";
import { otpLockedResponse } from "@/lib/otp-response";

const resetPasswordSchema = z.object({
  email: z.string().trim().email().transform((val) => val.toLowerCase()),
  otp: z.string().trim().length(6),
  newPassword: z.string().min(8, "Password must be at least 8 characters."),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = resetPasswordSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          message: parsed.error.issues[0]?.message || "Invalid input data.",
        },
        { status: 400 },
      );
    }

    const { email, otp, newPassword } = parsed.data;

    const otpResult = await checkOtp(email, otp);

    if (otpResult === "locked") {
      return otpLockedResponse();
    }

    if (otpResult !== "valid") {
      return NextResponse.json(
        {
          success: false,
          message: "Expired or invalid OTP. Please request a new OTP code.",
        },
        { status: 400 },
      );
    }

    const cleanPassword = newPassword.trim();
    const hashedPassword = await hash(cleanPassword, 10);

    // 1. Fetch user by email to ensure account exists
    const userRows = await prisma.$queryRaw<Array<{ id: string; email: string }>>`
      SELECT "id", "email"
      FROM "User"
      WHERE TRIM(LOWER("email")) = TRIM(LOWER(${email}))
      LIMIT 1
    `;
    const user = userRows[0] ?? null;

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "No account found matching this email address to update.",
        },
        { status: 404 },
      );
    }

    // 2. Replace the password. The new tokenVersion ends all existing JWT sessions.
    await prisma.user.update({
      where: { id: user.id },
      data: { password: hashedPassword, tokenVersion: { increment: 1 } },
      select: { id: true },
    });

    // 3. Instantly revoke and delete any active session tokens for this user
    await prisma.$executeRaw`
      DELETE FROM "Session"
      WHERE "userId" = ${user.id}
    `;

    // 4. Instantly delete all OTP records for this email after successful password replacement
    await prisma.$executeRaw`
      DELETE FROM "PasswordResetOtp"
      WHERE TRIM(LOWER("email")) = TRIM(LOWER(${email}))
    `;

    return NextResponse.json({
      success: true,
      message: "Password updated successfully! Your new password has replaced the old one instantly.",
    });
  } catch (error) {
    console.error("Failed to reset password:", error);
    return NextResponse.json(
      { success: false, message: "Unable to reset password right now." },
      { status: 500 },
    );
  }
}
