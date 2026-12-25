import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { z } from "zod";

import { authOptions } from "@/auth";
import { prisma } from "@/lib/prisma";

const improveSchema = z.object({
  text: z.string().trim().min(10).max(6000),
  section: z.enum([
    "summary",
    "experience",
    "project",
    "skills",
    "education",
    "certification",
  ]),
  jobTitle: z.string().trim().max(120).optional().default(""),
});

type GeminiResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
  error?: {
    message?: string;
  };
};

const sectionInstructions: Record<
  z.infer<typeof improveSchema>["section"],
  string
> = {
  summary:
    "Rewrite this as a concise professional resume summary of 3 to 4 sentences. Highlight strengths, relevant technologies, practical impact, and career direction.",
  experience:
    "Rewrite this as strong resume experience content. Use action verbs, measurable impact where supported, concise wording, and ATS-friendly terminology. Do not invent facts or numbers.",
  project:
    "Rewrite this as a professional project description. Clearly state the problem, technologies used, key implementation work, and outcome. Do not invent facts.",
  skills:
    "Clean and organize these skills into a concise ATS-friendly comma-separated list. Remove duplicates and do not add unsupported skills.",
  education:
    "Rewrite this education information clearly and professionally without inventing institutions, qualifications, dates, or grades.",
  certification:
    "Rewrite this certification information clearly and professionally without adding unsupported details.",
};

function extractOutputText(data: GeminiResponse) {
  return (
    data.candidates
      ?.flatMap((candidate) => candidate.content?.parts ?? [])
      .map((part) => part.text?.trim())
      .filter(Boolean)
      .join("\n") ?? ""
  );
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.email) {
      return NextResponse.json(
        {
          success: false,
          message: "You must be signed in to use AI improvement.",
        },
        { status: 401 },
      );
    }

    const sessionEmail = session.user.email;
    const userId = (session.user as { id?: string })?.id;

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid JSON request body.",
        },
        { status: 400 },
      );
    }

    const result = improveSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Please provide valid improvement input.",
          errors: result.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    let user: { customGeminiApiKey: string | null } | null = null;

    const userRowsByEmail = await prisma.$queryRaw<
      Array<{ customGeminiApiKey: string | null }>
    >`
      SELECT "customGeminiApiKey"
      FROM "User"
      WHERE LOWER("email") = LOWER(${sessionEmail})
      LIMIT 1
    `;
    user = userRowsByEmail[0] ?? null;

    if (!user && userId) {
      const userRowsById = await prisma.$queryRaw<
        Array<{ customGeminiApiKey: string | null }>
      >`
        SELECT "customGeminiApiKey"
        FROM "User"
        WHERE "id" = ${userId}
        LIMIT 1
      `;
      user = userRowsById[0] ?? null;
    }

    const userApiKey = user?.customGeminiApiKey?.trim();
    const effectiveApiKey = userApiKey || process.env.GEMINI_API_KEY;
    const model = process.env.GEMINI_MODEL || "gemini-1.5-flash";

    if (!effectiveApiKey) {
      return NextResponse.json(
        {
          success: false,
          message:
            "No Gemini API key available. Please add your Gemini API key in the upgrade modal.",
        },
        { status: 503 },
      );
    }

    const { text, section, jobTitle } = result.data;
    const targetRole = jobTitle
      ? `The candidate is targeting the role: ${jobTitle}.`
      : "";

    const prompt = [
      "You are an expert resume writer.",
      "Improve only the supplied content.",
      "Preserve all factual details.",
      "Never invent achievements, employers, dates, qualifications, metrics, tools, or skills.",
      "Return only the improved resume content with no introduction, commentary, markdown heading, or quotation marks.",
      targetRole,
      `Task: ${sectionInstructions[section]}`,
      `Original content:\n${text}`,
    ]
      .filter(Boolean)
      .join("\n\n");

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);

    let response: Response;

    try {
      response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": effectiveApiKey,
          },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [{ text: prompt }],
              },
            ],
            generationConfig: {
              temperature: 0.4,
              maxOutputTokens: 700,
            },
          }),
          signal: controller.signal,
        },
      );
    } finally {
      clearTimeout(timeout);
    }

    const rawResponse = await response.text();

    if (!rawResponse) {
      throw new Error("The Gemini service returned an empty response.");
    }

    let data: GeminiResponse;

    try {
      data = JSON.parse(rawResponse) as GeminiResponse;
    } catch {
      throw new Error("The Gemini service returned an invalid response.");
    }

    if (!response.ok) {
      console.error("Gemini API error:", data.error?.message || rawResponse);

      return NextResponse.json(
        {
          success: false,
          message:
            response.status === 429
              ? "Gemini free-tier limit reached. Please try again shortly."
              : data.error?.message || "Unable to improve the content right now.",
        },
        { status: response.status >= 500 ? 502 : response.status },
      );
    }

    const improvedText = extractOutputText(data);

    if (!improvedText) {
      throw new Error("Gemini did not return improved content.");
    }

    return NextResponse.json({
      success: true,
      improvedText,
    });
  } catch (error) {
    console.error("Failed to improve resume content:", error);

    const message =
      error instanceof Error && error.name === "AbortError"
        ? "The Gemini request timed out. Please try again."
        : error instanceof Error
          ? error.message
          : "Unable to improve the content right now.";

    return NextResponse.json(
      { success: false, message },
      { status: 500 },
    );
  }
}