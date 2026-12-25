import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createHash, randomUUID } from "node:crypto";

import { authOptions } from "@/auth";
import { prisma } from "@/lib/prisma";
import { isAdminEmail } from "@/lib/admin";

const analyzeSchema = z.object({
  resumeText: z.string().trim().min(50).max(20000),
  jobDescription: z.string().trim().min(30).max(12000),
  resumeFileName: z.string().optional(),
  jobFileName: z.string().optional(),
  resumeId: z.string().nullable().optional(),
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
    status?: string;
    details?: Array<{
      retryDelay?: string;
    }>;
  };
};

type AnalysisResult = {
  atsScore: number;
  summary: string;
  matchedKeywords: string[];
  missingKeywords: string[];
  strengths: string[];
  improvements: string[];
};


type StoredAnalysisRecord = {
  atsScore: number;
  summary: string;
  matchedKeywords: unknown;
  missingKeywords: unknown;
  strengths: unknown;
  improvements: unknown;
};

type StoredAnalysisRow = StoredAnalysisRecord & {
  id: string;
};

function normalizeStoredStringArray(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function mapStoredAnalysis(record: StoredAnalysisRecord): AnalysisResult {
  return {
    atsScore: record.atsScore,
    summary: record.summary,
    matchedKeywords: normalizeStoredStringArray(record.matchedKeywords),
    missingKeywords: normalizeStoredStringArray(record.missingKeywords),
    strengths: normalizeStoredStringArray(record.strengths),
    improvements: normalizeStoredStringArray(record.improvements),
  };
}

type CachedAnalysis = {
  analysis: AnalysisResult;
  expiresAt: number;
};

const ANALYSIS_CACHE_TTL_MS = 15 * 60 * 1000;
const analysisCache = new Map<string, CachedAnalysis>();
const activeAnalysisRequests = new Map<string, Promise<AnalysisResult>>();

function checkIsAdminEmail(email?: string | null): boolean {
  return isAdminEmail(email);
}

function createAnalysisCacheKey(
  userEmail: string,
  resumeText: string,
  jobDescription: string,
) {
  return createHash("sha256")
    .update(userEmail)
    .update("\u0000")
    .update(resumeText)
    .update("\u0000")
    .update(jobDescription)
    .digest("hex");
}

function getCachedAnalysis(cacheKey: string) {
  const cached = analysisCache.get(cacheKey);

  if (!cached) return null;

  if (cached.expiresAt <= Date.now()) {
    analysisCache.delete(cacheKey);
    return null;
  }

  return cached.analysis;
}

function getRetryAfterSeconds(response: Response, rawResponse: string) {
  const retryAfterHeader = response.headers.get("retry-after");

  if (retryAfterHeader) {
    const headerSeconds = Number(retryAfterHeader);
    if (Number.isFinite(headerSeconds) && headerSeconds > 0) {
      return Math.ceil(headerSeconds);
    }
  }

  try {
    const parsed = JSON.parse(rawResponse) as GeminiResponse;
    const retryDelay = parsed.error?.details?.find(
      (detail) => typeof detail.retryDelay === "string",
    )?.retryDelay;

    if (retryDelay) {
      const seconds = Number.parseFloat(retryDelay.replace("s", ""));
      if (Number.isFinite(seconds) && seconds > 0) {
        return Math.ceil(seconds);
      }
    }
  } catch {
    // Do not invent a retry duration when Gemini omits one.
  }

  return null;
}

function extractGeminiText(data: GeminiResponse) {
  return (
    data.candidates
      ?.flatMap((candidate) => candidate.content?.parts ?? [])
      .map((part) => part.text?.trim())
      .filter(Boolean)
      .join("\n") ?? ""
  );
}

function cleanJsonText(value: string) {
  const cleaned = value
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");

  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error("Gemini did not return a JSON object.");
  }

  return cleaned.slice(firstBrace, lastBrace + 1);
}

function parseGeminiJson(value: string): unknown {
  const candidate = cleanJsonText(value)
    .replace(/^\uFEFF/, "")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/,\s*([}\]])/g, "$1");

  const parsed = JSON.parse(candidate) as unknown;

  if (typeof parsed === "string") {
    return JSON.parse(cleanJsonText(parsed)) as unknown;
  }

  return parsed;
}

function normalizeAnalysis(value: unknown): AnalysisResult {
  if (!value || typeof value !== "object") {
    throw new Error("Gemini returned an invalid analysis structure.");
  }

  const result = value as Partial<AnalysisResult>;
  const atsScore = Number(result.atsScore);

  if (!Number.isFinite(atsScore)) {
    throw new Error("Gemini did not return a valid ATS score.");
  }

  const normalizeList = (items: unknown) =>
    Array.isArray(items)
      ? items
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim())
          .filter(Boolean)
      : [];

  return {
    atsScore: Math.max(0, Math.min(100, Math.round(atsScore))),
    summary:
      typeof result.summary === "string" && result.summary.trim()
        ? result.summary.trim()
        : "No summary was returned.",
    matchedKeywords: normalizeList(result.matchedKeywords),
    missingKeywords: normalizeList(result.missingKeywords),
    strengths: normalizeList(result.strengths),
    improvements: normalizeList(result.improvements),
  };
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      return NextResponse.json(
        {
          success: false,
          message: "You must be signed in to analyze a resume.",
        },
        { status: 401 },
      );
    }

    const userId = (session.user as { id?: string })?.id;
    const sessionEmail = session.user?.email;

    if (!sessionEmail && !userId) {
      return NextResponse.json(
        {
          success: false,
          message: "You must be signed in to analyze a resume.",
        },
        { status: 401 },
      );
    }

    let user: { id: string; email: string; customGeminiApiKey: string | null } | null = null;

    if (sessionEmail) {
      const userRows = await prisma.$queryRaw<Array<{ id: string; email: string; customGeminiApiKey: string | null }>>`
        SELECT "id", "email", "customGeminiApiKey"
        FROM "User"
        WHERE LOWER("email") = LOWER(${sessionEmail})
        LIMIT 1
      `;
      user = userRows[0] ?? null;
    }

    if (!user && userId) {
      const userRows = await prisma.$queryRaw<Array<{ id: string; email: string; customGeminiApiKey: string | null }>>`
        SELECT "id", "email", "customGeminiApiKey"
        FROM "User"
        WHERE "id" = ${userId}
        LIMIT 1
      `;
      user = userRows[0] ?? null;
    }

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "Your user account could not be found.",
        },
        { status: 404 },
      );
    }

    const userApiKey = user.customGeminiApiKey?.trim();
    const effectiveApiKey = userApiKey || process.env.GEMINI_API_KEY;
    const isUsingCustomKey = Boolean(userApiKey && userApiKey.length > 5);
    const model = process.env.GEMINI_MODEL || "gemini-1.5-flash";

    if (!effectiveApiKey) {
      return NextResponse.json(
        {
          success: false,
          message: "No Gemini API key available. Please add your Gemini API key in the upgrade modal.",
        },
        { status: 503 },
      );
    }

    const isAdmin = checkIsAdminEmail(user?.email || session.user?.email);

    if (!isAdmin && !isUsingCustomKey) {
      const userAnalysisCount = await prisma.resumeAnalysis.count({
        where: { userId: user.id },
      });

      if (userAnalysisCount >= 1) {
        return NextResponse.json(
          {
            success: false,
            code: "PAYWALL_LIMIT",
            message: "Free tier limit reached (1/1 analyses used). Upgrade your plan or enter your own Gemini API key to continue.",
          },
          { status: 403 },
        );
      }
    }

    const body = await request.json();
    const parsed = analyzeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Please provide enough resume text and job-description content.",
          errors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const { resumeText, jobDescription, resumeFileName, jobFileName, resumeId } = parsed.data;

    const cacheKey = createAnalysisCacheKey(
      user.id,
      resumeText,
      jobDescription,
    );
    const cachedAnalysis = getCachedAnalysis(cacheKey);

    if (cachedAnalysis) {
      return NextResponse.json({
        success: true,
        cached: true,
        analysis: cachedAnalysis,
      });
    }

    const storedRows = await prisma.$queryRaw<StoredAnalysisRow[]>`
      SELECT
        "id",
        "atsScore",
        "summary",
        "matchedKeywords",
        "missingKeywords",
        "strengths",
        "improvements"
      FROM "ResumeAnalysis"
      WHERE "userId" = ${user.id}
        AND "inputHash" = ${cacheKey}
      LIMIT 1
    `;
    const storedAnalysis = storedRows[0] ?? null;

    if (storedAnalysis) {
      const analysis = mapStoredAnalysis(storedAnalysis);

      analysisCache.set(cacheKey, {
        analysis,
        expiresAt: Date.now() + ANALYSIS_CACHE_TTL_MS,
      });

      return NextResponse.json({
        success: true,
        cached: true,
        persisted: true,
        analysis,
      });
    }

    const activeRequest = activeAnalysisRequests.get(cacheKey);

    if (activeRequest) {
      const analysis = await activeRequest;

      return NextResponse.json({
        success: true,
        cached: true,
        analysis,
      });
    }

    const prompt = `
You are an expert ATS (Applicant Tracking System) resume evaluator.
Perform a thorough, structured comparison of the resume against the job description.
Return only valid JSON. Do not use markdown fences or add commentary.
Do not invent experience, skills, achievements, keywords, or qualifications.

SCORING METHODOLOGY — use this weighted rubric to calculate atsScore:

1. Skills & Tech Stack Alignment (35% weight):
   - Compare every required and preferred skill/technology in the job description against the resume.
   - Count exact matches AND semantic equivalents (e.g., "JS" = "JavaScript", "React.js" = "React", "REST API" = "RESTful APIs").
   - Score = (matched skills / total required+preferred skills) × 35

2. Experience & Responsibilities Alignment (25% weight):
   - Compare job responsibilities and required experience with the resume's work experience and projects.
   - Consider demonstrated skills even if exact job titles differ.
   - Score = alignment percentage × 25

3. Education & Qualifications (15% weight):
   - Compare degree, field of study, and certifications.
   - Full match = 15, partial match = 8-12, no match = 0-5.

4. Project & Practical Work Relevance (15% weight):
   - Evaluate how well the candidate's projects demonstrate the required skills.
   - Consider technology stack used, complexity, and relevance to the role.
   - Score = relevance percentage × 15

5. Resume Quality & ATS Formatting (10% weight):
   - Check for clear section headings, quantified achievements, action verbs, and ATS-parseable formatting.
   - Score = quality percentage × 10

atsScore = Sum of all 5 category scores (round to nearest integer, 0–100).

Use this exact JSON shape:
{
  "atsScore": 0,
  "summary": "",
  "matchedKeywords": [],
  "missingKeywords": [],
  "strengths": [],
  "improvements": []
}

Rules:
- atsScore must be the weighted sum from the rubric above (integer 0–100).
- matchedKeywords: list ALL skills, technologies, and key terms found in BOTH the resume and job description (up to 15 items). Include semantic equivalents.
- missingKeywords: list important job-description terms that are genuinely ABSENT from the resume (up to 10 items). Do NOT list terms that are present under a different name.
- strengths: exactly 4 concise, specific points about what makes this resume strong for this role.
- improvements: exactly 5 specific, actionable suggestions to improve the match score.
- summary: 2-3 sentence professional assessment of the candidate's fit for this specific role.
- Be fair and thorough. Do not deflate scores unnecessarily. If a skill is demonstrated through projects, count it as matched.

RESUME:
${resumeText}

JOB DESCRIPTION:
${jobDescription}
`.trim();

    const analysisPromise = (async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 45000);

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
                temperature: 0.2,
                maxOutputTokens: 3000,
                responseMimeType: "application/json",
                responseSchema: {
                  type: "OBJECT",
                  properties: {
                    atsScore: { type: "INTEGER" },
                    summary: { type: "STRING" },
                    matchedKeywords: {
                      type: "ARRAY",
                      items: { type: "STRING" },
                    },
                    missingKeywords: {
                      type: "ARRAY",
                      items: { type: "STRING" },
                    },
                    strengths: {
                      type: "ARRAY",
                      items: { type: "STRING" },
                    },
                    improvements: {
                      type: "ARRAY",
                      items: { type: "STRING" },
                    },
                  },
                  required: [
                    "atsScore",
                    "summary",
                    "matchedKeywords",
                    "missingKeywords",
                    "strengths",
                    "improvements",
                  ],
                },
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
        throw new Error("Gemini returned an empty response.");
      }

      let data: GeminiResponse;

      try {
        data = JSON.parse(rawResponse) as GeminiResponse;
      } catch {
        throw new Error("Gemini returned an invalid API response.");
      }

      if (!response.ok) {
        console.error(
          "Gemini ATS analysis error:",
          data.error?.message || rawResponse,
        );

        if (response.status === 429) {
          const retryAfterSeconds = getRetryAfterSeconds(response, rawResponse);
          const quotaError = new Error("GEMINI_QUOTA");
          Object.assign(quotaError, { retryAfterSeconds });
          throw quotaError;
        }

        throw new Error(
          data.error?.message || "Unable to analyze the resume right now.",
        );
      }

      const outputText = extractGeminiText(data);

      if (!outputText) {
        throw new Error("Gemini did not return ATS analysis content.");
      }

      let parsedAnalysis: unknown;

      try {
        parsedAnalysis = parseGeminiJson(outputText);
      } catch (parseError) {
        console.error("Invalid Gemini ATS JSON:", {
          outputText,
          parseError,
        });
        throw new Error("Gemini returned analysis in an invalid JSON format.");
      }

      const analysis = normalizeAnalysis(parsedAnalysis);

      analysisCache.set(cacheKey, {
        analysis,
        expiresAt: Date.now() + ANALYSIS_CACHE_TTL_MS,
      });

      const analysisId = randomUUID();
      const now = new Date();

      await prisma.$executeRaw`
        INSERT INTO "ResumeAnalysis" (
          "id",
          "userId",
          "resumeId",
          "resumeFileName",
          "jobFileName",
          "resumeText",
          "jobDescription",
          "inputHash",
          "atsScore",
          "summary",
          "matchedKeywords",
          "missingKeywords",
          "strengths",
          "improvements",
          "createdAt",
          "updatedAt"
        ) VALUES (
          ${analysisId},
          ${user.id},
          ${resumeId || null},
          ${resumeFileName || ""},
          ${jobFileName || ""},
          ${resumeText},
          ${jobDescription},
          ${cacheKey},
          ${analysis.atsScore},
          ${analysis.summary},
          CAST(${JSON.stringify(analysis.matchedKeywords)} AS jsonb),
          CAST(${JSON.stringify(analysis.missingKeywords)} AS jsonb),
          CAST(${JSON.stringify(analysis.strengths)} AS jsonb),
          CAST(${JSON.stringify(analysis.improvements)} AS jsonb),
          ${now},
          ${now}
        )
        ON CONFLICT ("userId", "inputHash")
        DO UPDATE SET
          "resumeId" = COALESCE(EXCLUDED."resumeId", "ResumeAnalysis"."resumeId"),
          "resumeFileName" = CASE WHEN EXCLUDED."resumeFileName" <> '' THEN EXCLUDED."resumeFileName" ELSE "ResumeAnalysis"."resumeFileName" END,
          "jobFileName" = CASE WHEN EXCLUDED."jobFileName" <> '' THEN EXCLUDED."jobFileName" ELSE "ResumeAnalysis"."jobFileName" END,
          "atsScore" = EXCLUDED."atsScore",
          "summary" = EXCLUDED."summary",
          "matchedKeywords" = EXCLUDED."matchedKeywords",
          "missingKeywords" = EXCLUDED."missingKeywords",
          "strengths" = EXCLUDED."strengths",
          "improvements" = EXCLUDED."improvements",
          "updatedAt" = EXCLUDED."updatedAt"
      `;

      return analysis;
    })();

    activeAnalysisRequests.set(cacheKey, analysisPromise);

    let analysis: AnalysisResult;

    try {
      analysis = await analysisPromise;
    } finally {
      activeAnalysisRequests.delete(cacheKey);
    }

    return NextResponse.json({
      success: true,
      cached: false,
      persisted: true,
      analysis,
    });
  } catch (error) {
    console.error("Failed to analyze resume:", error);

    if (error instanceof Error && error.message === "GEMINI_QUOTA") {
      const retryAfterSeconds = (error as Error & {
        retryAfterSeconds?: number | null;
      }).retryAfterSeconds;

      return NextResponse.json(
        {
          success: false,
          code: "GEMINI_QUOTA",
          retryAfterSeconds:
            typeof retryAfterSeconds === "number" ? retryAfterSeconds : null,
          message:
            typeof retryAfterSeconds === "number"
              ? `Gemini free-tier limit reached. Retry after ${retryAfterSeconds} seconds.`
              : "Gemini free-tier quota is currently exhausted. Try again later or use another API key/project.",
        },
        { status: 429 },
      );
    }

    const errStr = error instanceof Error ? error.message : "";
    const isFetchFailed = errStr.includes("fetch failed") || errStr.includes("ENOTFOUND") || errStr.includes("network");

    const message =
      error instanceof Error && error.name === "AbortError"
        ? "The ATS analysis request timed out (45s limit). Please try again."
        : isFetchFailed
          ? "Unable to reach Gemini API. Please check your internet connection or verify your Gemini API key."
          : error instanceof Error
            ? error.message
            : "Unable to analyze the resume right now.";

    return NextResponse.json(
      { success: false, message },
      { status: 500 },
    );
  }
}