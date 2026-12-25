import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createOtp, discardOtp } from "@/lib/otp";
import { otpWaitResponse } from "@/lib/otp-response";

const sendEmailOtpSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address.")
    .transform((val) => val.toLowerCase()),
  phone: z.string().trim().optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = sendEmailOtpSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          message: parsed.error.issues[0]?.message || "Invalid email address.",
        },
        { status: 400 },
      );
    }

    const { email, phone } = parsed.data;

    // Check if user account already exists in database before sending OTP
    const cleanPhone = phone ? phone.replace(/[^0-9]/g, "") : "";
    const existingUsers = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "User"
      WHERE LOWER("email") = LOWER(${email})
         OR (${cleanPhone !== ""} AND "phone" = ${cleanPhone})
      LIMIT 1
    `;

    if (existingUsers.length > 0) {
      return NextResponse.json(
        {
          success: false,
          message: "An account with this email address or mobile number already exists. Please sign in instead.",
        },
        { status: 400 },
      );
    }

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

    // Call Resend REST API to send real-time email
    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "AI Resume Builder <onboarding@resend.dev>",
        to: [email],
        subject: "Your Account Verification OTP Code",
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; rounded: 12px;">
            <h2 style="color: #0284c7; margin-bottom: 10px;">AI Resume Builder Verification</h2>
            <p style="font-size: 16px; color: #333333;">Use the following 6-digit OTP code to verify your account registration:</p>
            <div style="background-color: #f0f9ff; padding: 15px; text-align: center; border-radius: 8px; font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #0369a1; margin: 20px 0;">
              ${createdOtp.otp}
            </div>
            <p style="font-size: 14px; color: #666666;">This code is valid for 10 minutes. If you did not request this, please ignore this email.</p>
          </div>
        `,
      }),
    });

    const resendData = await resendRes.json();

    // STRICT CHECK: If Resend API returns an error response, DO NOT tell the user that OTP was sent!
    if (!resendRes.ok || resendData.error) {
      console.error("Resend API error response:", resendData);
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
      status: "OTP_SENT",
      email,
      resendId: resendData.id,
      message: `OTP code sent successfully to ${email}. Please check your inbox.`,
    });
  } catch (error) {
    console.error("Failed to process send-email-otp:", error);
    return NextResponse.json(
      {
        success: false,
        message: "An unexpected error occurred while sending OTP email.",
      },
      { status: 500 },
    );
  }
}
