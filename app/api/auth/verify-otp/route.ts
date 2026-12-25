import { NextResponse } from "next/server";
import { z } from "zod";
import { checkOtp } from "@/lib/otp";
import { otpLockedResponse } from "@/lib/otp-response";

const verifyOtpSchema = z.object({
  email: z.string().trim().email().transform((val) => val.toLowerCase()),
  otp: z.string().trim().length(6),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = verifyOtpSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: "Please provide a valid 6-digit OTP code." },
        { status: 400 },
      );
    }

    const { email, otp } = parsed.data;

    const otpResult = await checkOtp(email, otp);

    if (otpResult === "locked") {
      return otpLockedResponse();
    }

    if (otpResult === "invalid") {
      return NextResponse.json(
        { success: false, message: "Invalid OTP code. Please check and try again." },
        { status: 400 },
      );
    }

    if (otpResult === "expired") {
      return NextResponse.json(
        {
          success: false,
          message: "This OTP code has expired. Please request a new one.",
        },
        { status: 400 },
      );
    }

    return NextResponse.json({
      success: true,
      message: "OTP code verified successfully.",
    });
  } catch (error) {
    console.error("Failed to verify OTP:", error);
    return NextResponse.json(
      { success: false, message: "Unable to verify OTP right now." },
      { status: 500 },
    );
  }
}
