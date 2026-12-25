import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createOtp, discardOtp } from "@/lib/otp";
import { otpWaitResponse } from "@/lib/otp-response";
import { userFriendlyError } from "@/lib/error";

const forgotPasswordSchema = z.object({
  email: z.string().trim().email().transform((val) => val.toLowerCase()),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = forgotPasswordSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: "Please provide a valid email address." },
        { status: 400 },
      );
    }

    const { email } = parsed.data;

    const userRows = await prisma.$queryRaw<Array<{ id: string; email: string }>>`
      SELECT "id", "email"
      FROM "User"
      WHERE LOWER("email") = LOWER(${email})
      LIMIT 1
    `;
    const user = userRows[0] ?? null;

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "No account found with this email address.",
        },
        { status: 404 },
      );
    }

    // Send 6-digit OTP via Resend API
    const rawKey = process.env.RESEND_API_KEY || "";
    const resendApiKey = rawKey.replace(/[;,\s'"]+$/g, "").replace(/^[;,\s'"]+/g, "").trim();

    if (!resendApiKey) {
      return NextResponse.json(
        {
          success: false,
          message: "RESEND_API_KEY is missing from environment variables.",
        },
        { status: 500 },
      );
    }

    const createdOtp = await createOtp(email);

    if (!createdOtp.ok) {
      return otpWaitResponse(createdOtp.retryAfterSeconds);
    }

    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "AI Resume Builder <onboarding@resend.dev>",
        to: [user.email],
        subject: "Your Password Reset OTP Code — AI Resume Builder",
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 0 auto; padding: 20px; background-color: #111; color: #fff; border-radius: 12px; border: 1px solid #333;">
            <h2 style="color: #fff; margin-bottom: 8px;">Reset Your Password</h2>
            <p style="color: #aaa; font-size: 14px; line-height: 1.5;">
              You requested a password reset for your AI Resume Builder account. Use the 6-digit OTP code below to continue.
            </p>
            <div style="background-color: #1c1c1e; border: 1px dashed #555; padding: 18px; text-align: center; border-radius: 10px; margin: 24px 0;">
              <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #38bdf8;">${createdOtp.otp}</span>
            </div>
            <p style="color: #888; font-size: 12px;">
              This OTP code will expire in 10 minutes. If you did not request a password reset, please ignore this email.
            </p>
          </div>
        `,
      }),
    });

    const resendData = await resendRes.json();

    // STRICT CHECK: If Resend API returns an error response, DO NOT tell the user that OTP was sent!
    if (!resendRes.ok || resendData.error) {
      console.error("Resend API error response during forgot-password:", resendData);
      await discardOtp(createdOtp.id);
      return NextResponse.json(
        {
          success: false,
          message: "Email delivery is currently unavailable. Please try again later.",
        },
        { status: resendRes.status || 500 },
      );
    }

    return NextResponse.json({
      success: true,
      email: user.email,
      resendId: resendData.id,
      message: `A 6-digit OTP code has been sent to ${user.email} via Resend.`,
    });
  } catch (error) {
    console.error("Failed to generate OTP:", error);
    return NextResponse.json(
      {
        success: false,
        message: userFriendlyError(error),
      },
      { status: 500 },
    );
  }
}
