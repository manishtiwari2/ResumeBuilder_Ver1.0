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
    .min(8, "Password must contain at least 8 characters."),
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

    if (!process.env.DATABASE_URL) {
      return NextResponse.json(
        {
          success: false,
          message: "Database is not configured on the server (DATABASE_URL missing).",
        },
        { status: 500 },
      );
    }

    const { name, email, password } = parsed.data;

    const existingUser = await prisma.user.findFirst({
      where: {
        email: {
          equals: email,
          mode: "insensitive",
        },
      },
      select: { id: true },
    });

    if (existingUser) {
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

    await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        emailVerified: new Date(),
      },
      select: { id: true },
    });

    return NextResponse.json({
      success: true,
      message: "Account created successfully!",
    });
  } catch (error) {
    console.error("Failed to register user:", error);
    const errObj = error as { code?: string; name?: string; message?: string };

    if (errObj?.code === "P2002") {
      return NextResponse.json(
        {
          success: false,
          alreadyExists: true,
          message: "An account with this email already exists. Please sign in instead.",
        },
        { status: 409 },
      );
    }

    const reason = errObj?.code || errObj?.name || "UNKNOWN";
    return NextResponse.json(
      {
        success: false,
        message: `Unable to create account right now (${reason}). Please try again.`,
      },
      { status: 500 },
    );
  }
}
