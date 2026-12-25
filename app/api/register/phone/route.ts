import { NextResponse } from "next/server";
import { hash } from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkOtp } from "@/lib/otp";
import { otpLockedResponse } from "@/lib/otp-response";

const registerPhoneSchema = z.object({
  firstName: z.string().trim().min(2, "First name must be at least 2 characters."),
  lastName: z.string().trim().min(1, "Last name is required."),
  email: z.string().trim().email("Please enter a valid email address.").transform((val) => val.toLowerCase()),
  phone: z
    .string()
    .trim()
    .min(10, "Please enter a valid 10-digit mobile number.")
    .max(15)
    .regex(/^[0-9+\-\s]+$/, "Please enter a valid mobile number."),
  password: z.string().min(8, "Password must be at least 8 characters.").optional().or(z.literal("")),
  otp: z.string().trim().length(6, "Please enter the 6-digit OTP code."),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = registerPhoneSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          message: parsed.error.issues[0]?.message || "Invalid registration data.",
        },
        { status: 400 },
      );
    }

    const { firstName, lastName, email, phone, password, otp } = parsed.data;
    const cleanPhone = phone.replace(/[^0-9]/g, "");

    const otpResult = await checkOtp(email, otp);

    if (otpResult === "locked") {
      return otpLockedResponse();
    }

    if (otpResult === "invalid") {
      return NextResponse.json(
        { success: false, message: "Invalid OTP code. Please check your email and try again." },
        { status: 400 },
      );
    }

    if (otpResult === "expired") {
      return NextResponse.json(
        { success: false, message: "This OTP code has expired. Please generate a new OTP." },
        { status: 400 },
      );
    }

    // Check if account already exists with this email or mobile number
    const existingUsers = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "User"
      WHERE LOWER("email") = LOWER(${email}) OR "phone" = ${cleanPhone}
      LIMIT 1
    `;

    if (existingUsers.length > 0) {
      return NextResponse.json(
        {
          success: false,
          message: "An account already exists with this email address or mobile number. Please sign in.",
        },
        { status: 400 },
      );
    }

    const cleanPassword = password ? password.trim() : null;
    const hashedPassword = cleanPassword ? await hash(cleanPassword, 10) : null;
    const userId = `usr_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const fullName = `${firstName.trim()} ${lastName.trim()}`;
    const now = new Date();

    // Create user in PostgreSQL database using raw SQL
    await prisma.$executeRaw`
      INSERT INTO "User" ("id", "name", "email", "phone", "password", "createdAt", "updatedAt")
      VALUES (${userId}, ${fullName}, ${email}, ${cleanPhone}, ${hashedPassword}, ${now}, ${now})
    `;

    // Clean up OTP record
    await prisma.$executeRaw`
      DELETE FROM "PhoneOtp"
      WHERE "phone" = ${cleanPhone}
    `;

    return NextResponse.json({
      success: true,
      message: "Account created successfully!",
    });
  } catch (error) {
    console.error("Failed to register user:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Unable to create account right now. Please try again.",
      },
      { status: 500 },
    );
  }
}
