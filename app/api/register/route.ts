import { NextResponse } from "next/server";
import { hash } from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(100, "Full name is too long."),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address.")
    .transform((val) => val.toLowerCase()),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters."),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          message: parsed.error.issues[0]?.message || "Invalid registration data.",
        },
        { status: 400 },
      );
    }

    const { name, email, password } = parsed.data;

    // Check if an account already exists with this email
    const existingUsers = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "User"
      WHERE TRIM(LOWER("email")) = TRIM(LOWER(${email}))
      LIMIT 1
    `;

    if (existingUsers.length > 0) {
      return NextResponse.json(
        {
          success: false,
          alreadyExists: true,
          message: "An account with this email already exists. Please sign in instead.",
        },
        { status: 409 },
      );
    }

    const hashedPassword = await hash(password.trim(), 10);
    const userId = `usr_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const now = new Date();

    await prisma.$executeRaw`
      INSERT INTO "User" ("id", "name", "email", "password", "emailVerified", "createdAt", "updatedAt")
      VALUES (${userId}, ${name}, ${email}, ${hashedPassword}, ${now}, ${now}, ${now})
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
