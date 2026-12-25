"use client";

import Link from "next/link";
import { StrengthsGaps } from "./components/StrengthsGaps";
import { PricingModal } from "@/components/PricingModal";
import { useRouter } from "next/navigation";
import "./largeFrame.css";
import { getSession } from "next-auth/react";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  Download,
  FileSearch,
  History,
  Network,
  SearchCheck,
  Sparkles,
  Target,
  Upload,
  X,
} from "lucide-react";
import { ATSBreakdown } from "./components/ATSBreakdown";
import { SkillMatch } from "./components/SkillMatch";
import { ResumeIntelligenceMap } from "./components/ResumeIntelligenceMap";
import { NodeDetailDrawer } from "./components/NodeDetailDrawer";
import { GraphNode } from "./utils/analysisToGraph";

type AnalysisResult = {
  atsScore: number;
  summary: string;
  matchedKeywords: string[];
  missingKeywords: string[];
  strengths: string[];
  improvements: string[];
};

type AnalyzeResponse = {
  success: boolean;
  message?: string;
  analysis?: AnalysisResult;
};

type ExtractFileResponse = {
  success: boolean;
  message?: string;
  code?: string;
  retryAfterSeconds?: number | null;
  fileName?: string;
  text?: string;
};

type UploadTarget = "resume" | "job";

function getMessagePresentation(message: string) {
  const normalized = message.toLowerCase();

  if (
    normalized.includes("unable") ||
    normalized.includes("must contain") ||
    normalized.includes("invalid") ||
    normalized.includes("failed") ||
    normalized.includes("quota") ||
    normalized.includes("already being processed")
  ) {
    return {
      container: "border-red-500/25 bg-red-500/[0.08] text-red-200",
      dot: "bg-red-400",
    };
  }

  if (
    normalized.includes("success") ||
    normalized.includes("downloaded") ||
    normalized.includes("loaded") ||
    normalized.includes("read successfully")
  ) {
    return {
      container: "border-emerald-500/20 bg-emerald-500/[0.07] text-emerald-200",
      dot: "bg-emerald-400",
    };
  }

  return {
    container: "border-violet-400/20 bg-violet-400/[0.07] text-violet-200",
    dot: "bg-violet-300",
  };
}

function getScorePresentation(score: number) {
  if (score >= 85) {
    return {
      label: "Excellent match",
      accent: "text-amber-200",
      ring: "from-amber-300 via-yellow-400 to-orange-500",
      glow: "shadow-[0_0_45px_rgba(251,191,36,0.38)]",
      panel:
        "border-amber-300/30 bg-gradient-to-br from-amber-300/10 via-yellow-400/5 to-orange-500/10",
      dot: "bg-amber-300",
    };
  }

  if (score >= 70) {
    return {
      label: "Good match",
      accent: "text-emerald-300",
      ring: "from-emerald-300 via-green-400 to-teal-500",
      glow: "shadow-[0_0_38px_rgba(52,211,153,0.25)]",
      panel:
        "border-emerald-400/25 bg-gradient-to-br from-emerald-400/10 to-teal-500/5",
      dot: "bg-emerald-300",
    };
  }

  if (score >= 50) {
    return {
      label: "Moderate match",
      accent: "text-yellow-300",
      ring: "from-yellow-300 via-yellow-400 to-amber-500",
      glow: "shadow-[0_0_38px_rgba(250,204,21,0.22)]",
      panel:
        "border-yellow-400/25 bg-gradient-to-br from-yellow-400/10 to-amber-500/5",
      dot: "bg-yellow-300",
    };
  }

  return {
    label: "Needs improvement",
    accent: "text-red-300",
    ring: "from-red-400 via-rose-500 to-red-700",
    glow: "shadow-[0_0_38px_rgba(239,68,68,0.2)]",
    panel:
      "border-red-500/25 bg-gradient-to-br from-red-500/10 to-rose-500/5",
    dot: "bg-red-400",
  };
}

function wrapReportText(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let currentLine = "";

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;

    if (context.measureText(testLine).width <= maxWidth) {
      currentLine = testLine;
    } else {
      if (currentLine) lines.push(currentLine);
      currentLine = word;
    }
  }

  if (currentLine) lines.push(currentLine);
  return lines;
}

function drawReportPanel(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  fillStyle: string,
  strokeStyle?: string,
) {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
  context.fillStyle = fillStyle;
  context.fill();

  if (strokeStyle) {
    context.strokeStyle = strokeStyle;
    context.lineWidth = 2;
    context.stroke();
  }
}

async function createCurrentAnalysisReport(
  analysis: AnalysisResult,
  resumeFileName: string,
  jobFileName: string,
) {
  const canvas = document.createElement("canvas");
  canvas.width = 1400;
  canvas.height = 1900;

  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Unable to create ATS report image.");
  }

  const background = context.createLinearGradient(0, 0, 1400, 1900);
  background.addColorStop(0, "#070708");
  background.addColorStop(0.5, "#12121A");
  background.addColorStop(1, "#09090B");
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);

  drawReportPanel(
    context,
    70,
    70,
    1260,
    1760,
    42,
    "rgba(14,14,20,0.97)",
    "rgba(255,255,255,0.11)",
  );

  context.fillStyle = "#C4B5FD";
  context.font = "700 28px Arial";
  context.fillText("AI RESUME ANALYZER", 120, 145);

  context.fillStyle = "#FFFFFF";
  context.font = "700 48px Arial";
  context.fillText(
    resumeFileName || "Current Resume Analysis",
    120,
    215,
    850,
  );

  context.fillStyle = "#8B8B97";
  context.font = "400 24px Arial";
  context.fillText(
    jobFileName || "Pasted job description",
    120,
    260,
    850,
  );

  const scoreColor =
    analysis.atsScore >= 80
      ? "#6EE7B7"
      : analysis.atsScore >= 60
        ? "#FCD34D"
        : "#FDA4AF";

  drawReportPanel(
    context,
    1040,
    115,
    220,
    175,
    28,
    "rgba(255,255,255,0.045)",
    "rgba(255,255,255,0.10)",
  );
  context.textAlign = "center";
  context.fillStyle = scoreColor;
  context.font = "700 26px Arial";
  context.fillText("ATS SCORE", 1150, 165);
  context.font = "800 72px Arial";
  context.fillText(String(analysis.atsScore), 1150, 245);
  context.textAlign = "left";

  let cursorY = 345;

  const drawSection = (
    title: string,
    bodyLines: string[],
    accent: string,
    minimumHeight = 180,
  ) => {
    context.font = "400 25px Arial";
    const wrappedLines = bodyLines.flatMap((line) =>
      wrapReportText(context, line, 1120),
    );
    const sectionHeight = Math.max(
      minimumHeight,
      95 + wrappedLines.length * 38,
    );

    drawReportPanel(
      context,
      110,
      cursorY,
      1180,
      sectionHeight,
      28,
      "rgba(255,255,255,0.035)",
      "rgba(255,255,255,0.08)",
    );

    context.fillStyle = accent;
    context.font = "700 28px Arial";
    context.fillText(title, 150, cursorY + 52);

    context.fillStyle = "#D4D4D8";
    context.font = "400 25px Arial";
    let textY = cursorY + 100;

    for (const line of wrappedLines) {
      context.fillText(line, 150, textY);
      textY += 38;
    }

    cursorY += sectionHeight + 28;
  };

  drawSection(
    "Analysis Summary",
    [analysis.summary || "No summary was returned."],
    "#C4B5FD",
    230,
  );
  drawSection(
    "Matched Keywords",
    [analysis.matchedKeywords.join("  •  ") || "No matched keywords."],
    "#6EE7B7",
  );
  drawSection(
    "Missing Keywords",
    [analysis.missingKeywords.join("  •  ") || "No missing keywords."],
    "#FCD34D",
  );
  drawSection(
    "Strengths",
    analysis.strengths.length > 0
      ? analysis.strengths.map((item) => `• ${item}`)
      : ["No strengths were returned."],
    "#6EE7B7",
  );
  drawSection(
    "Improvements",
    analysis.improvements.length > 0
      ? analysis.improvements.map((item) => `• ${item}`)
      : ["No improvements were returned."],
    "#C4B5FD",
  );

  context.fillStyle = "#71717A";
  context.font = "400 21px Arial";
  context.fillText("Generated by AI Resume Analyzer", 120, 1780);
  context.textAlign = "right";
  context.fillText(new Date().toLocaleString("en-IN"), 1280, 1780);
  context.textAlign = "left";

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Unable to generate ATS report image."));
    }, "image/png");
  });
}

async function createPdfFromReportImage(imageBlob: Blob) {
  const imageBitmap = await createImageBitmap(imageBlob);
  const canvas = document.createElement("canvas");
  canvas.width = imageBitmap.width;
  canvas.height = imageBitmap.height;

  const context = canvas.getContext("2d");

  if (!context) {
    imageBitmap.close();
    throw new Error("Unable to prepare the PDF report.");
  }

  context.fillStyle = "#FFFFFF";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(imageBitmap, 0, 0);
  imageBitmap.close();

  const jpegBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Unable to prepare the PDF image."));
      },
      "image/jpeg",
      0.94,
    );
  });

  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  const encoder = new TextEncoder();
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const imageRatio = canvas.width / canvas.height;
  const pageRatio = pageWidth / pageHeight;

  let drawWidth = pageWidth;
  let drawHeight = pageHeight;
  let drawX = 0;
  let drawY = 0;

  if (imageRatio > pageRatio) {
    drawHeight = pageWidth / imageRatio;
    drawY = (pageHeight - drawHeight) / 2;
  } else {
    drawWidth = pageHeight * imageRatio;
    drawX = (pageWidth - drawWidth) / 2;
  }

  const chunks: BlobPart[] = [];
  const offsets: number[] = [0];
  let byteOffset = 0;

  const pushText = (value: string) => {
    const bytes = encoder.encode(value);
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer;
    chunks.push(buffer);
    byteOffset += bytes.length;
  };

  const pushBytes = (bytes: Uint8Array) => {
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer;
    chunks.push(buffer);
    byteOffset += bytes.length;
  };

  pushText("%PDF-1.4\n%âãÏÓ\n");

  offsets[1] = byteOffset;
  pushText("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  offsets[2] = byteOffset;
  pushText("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  offsets[3] = byteOffset;
  pushText(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth.toFixed(
      2,
    )} ${pageHeight.toFixed(
      2,
    )}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>\nendobj\n`,
  );

  const contentStream = `q\n${drawWidth.toFixed(2)} 0 0 ${drawHeight.toFixed(
    2,
  )} ${drawX.toFixed(2)} ${drawY.toFixed(2)} cm\n/Im0 Do\nQ\n`;
  const contentBytes = encoder.encode(contentStream);

  offsets[4] = byteOffset;
  pushText(`4 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushText("endstream\nendobj\n");

  offsets[5] = byteOffset;
  pushText(
    `5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`,
  );
  pushBytes(jpegBytes);
  pushText("\nendstream\nendobj\n");

  const xrefOffset = byteOffset;
  pushText("xref\n0 6\n");
  pushText("0000000000 65535 f \n");

  for (let index = 1; index <= 5; index += 1) {
    pushText(`${String(offsets[index]).padStart(10, "0")} 00000 n \n`);
  }

  pushText(
    `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`,
  );

  return new Blob(chunks, { type: "application/pdf" });
}

export default function AnalyzerPage() {
  const router = useRouter();
  const [resumeText, setResumeText] = useState("");

  useEffect(() => {
    const pendingResumeText = window.localStorage.getItem(
      "pendingAtsResumeText",
    );

    if (!pendingResumeText) {
      return;
    }

    setResumeText(pendingResumeText);
    setResumeFileName("AI-generated resume");
    setMessage("AI resume details loaded successfully.");
  }, []);
  const [jobDescription, setJobDescription] = useState("");
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [showAnalysisSuccess, setShowAnalysisSuccess] = useState(false);
  const [message, setMessage] = useState("");
  const [resumeFileName, setResumeFileName] = useState("");
  const [jobFileName, setJobFileName] = useState("");
  const [isDownloadMenuOpen, setIsDownloadMenuOpen] = useState(false);
  const [isExtractingResume, setIsExtractingResume] = useState(false);
  const [isExtractingJob, setIsExtractingJob] = useState(false);
  const [selectedGraphNode, setSelectedGraphNode] = useState<GraphNode | null>(null);
  const extractedFileCacheRef = useRef<Map<string, string>>(new Map());
  const activeUploadRef = useRef<string | null>(null);
  const resultSectionRef = useRef<HTMLElement | null>(null);
  const downloadMenuRef = useRef<HTMLDivElement | null>(null);
  const scorePresentation = analysis
    ? getScorePresentation(analysis.atsScore)
    : null;

  const [currentUserEmail, setCurrentUserEmail] = useState<string | null>(null);
  const [isSessionLoaded, setIsSessionLoaded] = useState(false);
  const [hasCustomApiKey, setHasCustomApiKey] = useState(false);
  const [isAdminServerConfirmed, setIsAdminServerConfirmed] = useState(false);
  const [userAnalysisCount, setUserAnalysisCount] = useState<number>(0);
  const [isPricingModalOpen, setIsPricingModalOpen] = useState(false);

  const isAdmin = isAdminServerConfirmed;

  useEffect(() => {
    const checkSessionAndCount = async () => {
      const session = await getSession();

      if (!session) {
        router.replace("/login");
        return;
      }

      const email = session.user?.email ? session.user.email.trim() : "";
      setCurrentUserEmail(email);
      setIsSessionLoaded(true);

      try {
        const [res, keyRes] = await Promise.all([
          fetch("/api/analyses?page=1&limit=1", { cache: "no-store" }),
          fetch("/api/user/api-key", { cache: "no-store" }),
        ]);
        const data = await res.json();
        if (data.success && typeof data.total === "number") {
          setUserAnalysisCount(data.total);
        }
        const keyData = await keyRes.json();
        if (keyData.success) {
          if (keyData.hasKey) setHasCustomApiKey(true);
          if (keyData.isAdmin) setIsAdminServerConfirmed(true);
        }
      } catch {
        // Ignore count error
      }
    };

    void checkSessionAndCount();
  }, [router]);

  useEffect(() => {
    if (!isDownloadMenuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        downloadMenuRef.current &&
        !downloadMenuRef.current.contains(event.target as Node)
      ) {
        setIsDownloadMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsDownloadMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isDownloadMenuOpen]);


  const handleFileUpload = async (file: File, target: UploadTarget) => {
    setMessage("");

    if (isSessionLoaded && !isAdmin && !hasCustomApiKey && userAnalysisCount >= 1) {
      setMessage("Free analysis limit reached (1/1 used). Upgrade your plan or enter your own Gemini API key to analyze another resume.");
      setIsPricingModalOpen(true);
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setMessage("File size must be 10 MB or less.");
      return;
    }

    const fileFingerprint = `${file.name}:${file.size}:${file.lastModified}`;
    const cachedText = extractedFileCacheRef.current.get(fileFingerprint);

    if (cachedText) {
      if (target === "resume") {
        setResumeText(cachedText);
        setResumeFileName(file.name);
      } else {
        setJobDescription(cachedText);
        setJobFileName(file.name);
      }
      setMessage("Loaded extracted text from cache.");
      return;
    }

    if (activeUploadRef.current === fileFingerprint) {
      setMessage("This file is already being processed.");
      return;
    }

    const setExtracting =
      target === "resume" ? setIsExtractingResume : setIsExtractingJob;

    activeUploadRef.current = fileFingerprint;
    setExtracting(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 120 * 1000); // 2 minutes

      const response = await fetch("/api/files/extract", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const rawResponse = await response.text();

      if (!rawResponse) {
        throw new Error("The file extraction API returned an empty response.");
      }

      let data: ExtractFileResponse;

      try {
        data = JSON.parse(rawResponse) as ExtractFileResponse;
      } catch {
        throw new Error("The file extraction API returned an invalid response.");
      }

      if (response.status === 429 || data.code === "GEMINI_QUOTA") {
        throw new Error(
          "Gemini free-tier quota is currently unavailable. The API may return changing retry estimates, so no countdown is shown. Try again later or use another API key/project.",
        );
      }

      if (!response.ok || !data.text) {
        throw new Error(data.message || "Unable to read this file.");
      }

      if (target === "resume") {
        setResumeText(data.text);
        setResumeFileName(data.fileName || file.name);
      } else {
        setJobDescription(data.text);
        setJobFileName(data.fileName || file.name);
      }

      extractedFileCacheRef.current.set(fileFingerprint, data.text);
      setMessage("File read successfully.");
      } catch (error) {
        console.error("Failed to extract uploaded file:", error);
        // Translate technical errors into user‑friendly messages
        const friendlyMessage = (() => {
          if (!(error instanceof Error)) return "Unable to read this file right now.";
          const msg = error.message;
          if (msg.includes("AI document reading took longer")) {
            return "The file is taking longer than expected to process. Please try a smaller PDF or try again later.";
          }
          if (msg.includes("Gemini free-tier quota") || msg.includes("Gemini quota")) {
            return "The service is temporarily unavailable due to usage limits. Please try again in a few minutes.";
          }
          if (msg.includes("File size must be")) {
            return "The uploaded file exceeds the allowed size limit. Please choose a smaller file.";
          }
          return "Unable to read this file right now. Please try again later.";
        })();
        setMessage(friendlyMessage);
      } finally {
      activeUploadRef.current = null;
      setExtracting(false);
    }
  };

  const clearUploadedFile = (target: UploadTarget) => {
    setMessage("");

    if (target === "resume") {
      setResumeFileName("");
      setResumeText("");
      return;
    }

    setJobFileName("");
    setJobDescription("");
  };

  const handleAnalyze = async () => {
    setMessage("");
    setShowAnalysisSuccess(false);
    setAnalysis(null);
    setIsDownloadMenuOpen(false);

    if (resumeText.trim().length < 50) {
      setMessage("Resume text must contain at least 50 characters.");
      return;
    }

    if (jobDescription.trim().length < 30) {
      setMessage("Job description must contain at least 30 characters.");
      return;
    }

    if (isSessionLoaded && !isAdmin && !hasCustomApiKey && userAnalysisCount >= 1) {
      setMessage("Free tier limit reached (1/1 analyses used). Upgrade your plan or enter your own Gemini API key to analyze another resume.");
      setIsPricingModalOpen(true);
      return;
    }

    setIsAnalyzing(true);

    let resumeId: string | null = null;
    try {
      const pendingDraftRaw = window.localStorage.getItem(
        "pendingAtsResumeDraft",
      );
      if (pendingDraftRaw) {
        const pendingDraft = JSON.parse(pendingDraftRaw) as { id?: string };
        if (pendingDraft.id && !pendingDraft.id.startsWith("ai-")) {
          resumeId = pendingDraft.id;
        }
      }
    } catch {
      resumeId = null;
    }

    try {
      const response = await fetch("/api/ai/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          resumeText: resumeText.trim(),
          jobDescription: jobDescription.trim(),
          resumeFileName: resumeFileName || "AI-generated resume",
          jobFileName: jobFileName || "Pasted job description",
          resumeId,
        }),
      });

      const rawResponse = await response.text();

      if (!rawResponse) {
        throw new Error("The analyzer API returned an empty response.");
      }

      let data: AnalyzeResponse & { code?: string };

      try {
        data = JSON.parse(rawResponse) as AnalyzeResponse & { code?: string };
      } catch {
        throw new Error("The analyzer API returned an invalid response.");
      }

      if (!response.ok || !data.analysis) {
        if (!isAdmin && !hasCustomApiKey && (response.status === 403 || data.code === "PAYWALL_LIMIT")) {
          setIsPricingModalOpen(true);
        }
        throw new Error(data.message || "Unable to analyze this resume.");
      }

      setAnalysis(data.analysis);
      setUserAnalysisCount((prev) => prev + 1);
      setShowAnalysisSuccess(true);
      window.setTimeout(() => setShowAnalysisSuccess(false), 1000);

      window.setTimeout(() => {
        resultSectionRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 420);
    } catch (error) {
      console.error("Failed to analyze resume:", error);
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to analyze this resume right now.",
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDownloadPng = async () => {
    if (!analysis) return;

    setMessage("");
    setIsDownloadMenuOpen(false);

    try {
      const reportBlob = await createCurrentAnalysisReport(
        analysis,
        resumeFileName,
        jobFileName,
      );
      const reportUrl = URL.createObjectURL(reportBlob);
      const anchor = document.createElement("a");
      anchor.href = reportUrl;
      anchor.download = `ats-analysis-${analysis.atsScore}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(reportUrl);
      setMessage("ATS report downloaded successfully.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to download the ATS report.",
      );
    }
  };

  const handleDownloadPdf = async () => {
    if (!analysis) return;

    setMessage("");
    setIsDownloadMenuOpen(false);

    try {
      const reportImage = await createCurrentAnalysisReport(
        analysis,
        resumeFileName,
        jobFileName,
      );
      const pdfBlob = await createPdfFromReportImage(reportImage);
      const pdfUrl = URL.createObjectURL(pdfBlob);
      const anchor = document.createElement("a");
      anchor.href = pdfUrl;
      anchor.download = `ats-analysis-${analysis.atsScore}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(pdfUrl);
      setMessage("ATS PDF report downloaded successfully.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to download the ATS PDF report.",
      );
    }
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-zinc-950 px-5 py-8 text-white">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="analyzer-bg-orb analyzer-bg-orb-one absolute left-[-10rem] top-[8%] h-[26rem] w-[26rem] rounded-full bg-violet-500/[0.08] blur-[120px]" />
        <div className="analyzer-bg-orb analyzer-bg-orb-two absolute right-[-9rem] top-[34%] h-[30rem] w-[30rem] rounded-full bg-sky-500/[0.06] blur-[135px]" />
        <div className="analyzer-bg-orb analyzer-bg-orb-three absolute bottom-[-11rem] left-[28%] h-[24rem] w-[24rem] rounded-full bg-emerald-500/[0.045] blur-[125px]" />

        <div className="analyzer-grid absolute inset-0 opacity-[0.08] [background-image:linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] [background-size:72px_72px] [mask-image:radial-gradient(circle_at_center,black,transparent_88%)]" />
      </div>

      <div className="relative z-10 mx-auto analyzer-container">
        <div className="flex flex-col gap-5 border-b border-zinc-800 pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Link
              href="/"
              className="group inline-flex h-11 items-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/80 px-4 text-sm font-semibold text-zinc-300 shadow-[0_12px_30px_rgba(0,0,0,0.2)] transition duration-200 hover:-translate-y-0.5 hover:border-violet-400/30 hover:bg-violet-400/10 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4 text-violet-300 transition-transform duration-200 group-hover:-translate-x-1" />
              Back to Home
            </Link>

            <div className="mt-5 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-700 bg-zinc-900">
                <FileSearch className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                  AI Resume Analyzer
                </h1>
                <p className="mt-1 text-zinc-400">
                  Optimize your resume to land more interviews.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/analyzer/history"
              className="inline-flex h-12 items-center gap-2 rounded-2xl border border-white/[0.09] bg-white/[0.035] px-5 text-sm font-semibold transition hover:border-violet-400/30"
            >
              <History className="h-4 w-4 text-violet-300" />
              History
            </Link>
          </div>
        </div>

        <section className="mt-8 grid gap-6 lg:grid-cols-2">
          <article className="rounded-3xl border border-zinc-800 bg-zinc-900/70 p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-zinc-200">
                  Resume
                </h2>
                <p className="mt-1 text-xs text-zinc-500">
                  Upload PDF, DOCX, or TXT up to 10 MB, or paste text manually.
                </p>
              </div>

              {resumeFileName && (
                <button
                  type="button"
                  onClick={() => clearUploadedFile("resume")}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-950 text-zinc-400 transition hover:border-red-400/40 hover:text-red-300"
                  aria-label="Remove uploaded resume"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <label className="mt-4 flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-dashed border-zinc-700 bg-zinc-950/70 px-4 py-4 transition hover:border-violet-400/50 hover:bg-zinc-950">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-500/10 text-violet-200">
                  <Upload className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-200">
                    {isExtractingResume
                      ? "Reading resume..."
                      : resumeFileName || "Choose resume file"}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-600">
                    PDF, DOCX, TXT
                  </p>
                </div>
              </div>
              <input
                type="file"
                accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                className="sr-only"
                disabled={isExtractingResume}
                onChange={(event) => {
                  if (isSessionLoaded && !isAdmin && !hasCustomApiKey && userAnalysisCount >= 1) {
                    setMessage("Free analysis limit reached (1/1 used). Upgrade your plan or enter your own Gemini API key to analyze another resume.");
                    setIsPricingModalOpen(true);
                    event.currentTarget.value = "";
                    return;
                  }
                  const file = event.target.files?.[0];
                  if (file) void handleFileUpload(file, "resume");
                  event.currentTarget.value = "";
                }}
              />
            </label>

            <div className="my-4 flex items-center gap-3 text-[11px] uppercase tracking-[0.2em] text-zinc-700">
              <span className="h-px flex-1 bg-zinc-800" />
              or paste manually
              <span className="h-px flex-1 bg-zinc-800" />
            </div>

            <textarea
              value={resumeText}
              onChange={(event) => setResumeText(event.target.value)}
              rows={18}
              placeholder="Paste your resume content here..."
              className="w-full resize-y rounded-2xl border border-zinc-700 bg-zinc-950 px-4 py-4 text-sm leading-6 outline-none transition placeholder:text-zinc-700 focus:border-zinc-400"
            />
            <p className="mt-2 text-right text-xs text-zinc-600">
              {resumeText.trim().length} characters
            </p>
          </article>

          <article className="rounded-3xl border border-zinc-800 bg-zinc-900/70 p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-zinc-200">
                  Job description
                </h2>
                <p className="mt-1 text-xs text-zinc-500">
                  Upload PDF, DOCX, or TXT up to 10 MB, or paste text manually.
                </p>
              </div>

              {jobFileName && (
                <button
                  type="button"
                  onClick={() => clearUploadedFile("job")}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-950 text-zinc-400 transition hover:border-red-400/40 hover:text-red-300"
                  aria-label="Remove uploaded job description"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <label className="mt-4 flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-dashed border-zinc-700 bg-zinc-950/70 px-4 py-4 transition hover:border-violet-400/50 hover:bg-zinc-950">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-500/10 text-violet-200">
                  <Upload className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-200">
                    {isExtractingJob
                      ? "Reading job description..."
                      : jobFileName || "Choose job description file"}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-600">
                    PDF, DOCX, TXT
                  </p>
                </div>
              </div>
              <input
                type="file"
                accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                className="sr-only"
                disabled={isExtractingJob}
                onChange={(event) => {
                  if (isSessionLoaded && !isAdmin && !hasCustomApiKey && userAnalysisCount >= 1) {
                    setMessage("Free analysis limit reached (1/1 used). Upgrade your plan or enter your own Gemini API key to analyze another resume.");
                    setIsPricingModalOpen(true);
                    event.currentTarget.value = "";
                    return;
                  }
                  const file = event.target.files?.[0];
                  if (file) void handleFileUpload(file, "job");
                  event.currentTarget.value = "";
                }}
              />
            </label>

            <div className="my-4 flex items-center gap-3 text-[11px] uppercase tracking-[0.2em] text-zinc-700">
              <span className="h-px flex-1 bg-zinc-800" />
              or paste manually
              <span className="h-px flex-1 bg-zinc-800" />
            </div>

            <textarea
              value={jobDescription}
              onChange={(event) => setJobDescription(event.target.value)}
              rows={18}
              placeholder="Paste the job description here..."
              className="w-full resize-y rounded-2xl border border-zinc-700 bg-zinc-950 px-4 py-4 text-sm leading-6 outline-none transition placeholder:text-zinc-700 focus:border-zinc-400"
            />
            <p className="mt-2 text-right text-xs text-zinc-600">
              {jobDescription.trim().length} characters
            </p>
          </article>
        </section>

        {message && (() => {
          const messagePresentation = getMessagePresentation(message);

          return (
            <div
              className={`mt-6 flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-sm shadow-[0_12px_30px_rgba(0,0,0,0.14)] ${messagePresentation.container}`}
            >
              <span
                className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${messagePresentation.dot}`}
              />
              <p className="leading-6">{message}</p>
            </div>
          );
        })()}


        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={isAnalyzing || isExtractingResume || isExtractingJob}
            aria-busy={isAnalyzing}
            aria-live="polite"
            className="inline-flex h-12 min-w-[210px] items-center justify-center gap-2 rounded-xl border border-violet-500/30 bg-violet-500/10 px-5 text-sm font-semibold text-violet-300 shadow-[0_12px_28px_rgba(76,29,149,0.14)] transition duration-200 hover:-translate-y-0.5 hover:border-violet-400/45 hover:bg-violet-500/20 hover:text-violet-200 disabled:cursor-wait disabled:opacity-60"
          >
            {isAnalyzing ? (
              <Sparkles className="h-4 w-4 text-violet-300" />
            ) : (
              <Sparkles className="h-4 w-4 text-violet-300" />
            )}
            {isAnalyzing ? "Analyzing Resume..." : "Analyze with AI"}
          </button>
        </div>

        {analysis && (
  <div className="large-frame container mx-auto">
    <section
      ref={resultSectionRef}
      className="mt-10 scroll-mt-8 space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-300/80">
            Analysis Result
          </p>

          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-white">
            Your ATS compatibility report
          </h2>
        </div>

        {/* Download */}
        <div ref={downloadMenuRef} className="relative">
          <button
            type="button"
            onClick={() =>
              setIsDownloadMenuOpen((current) => !current)
            }
            aria-expanded={isDownloadMenuOpen}
            aria-haspopup="menu"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl border border-white/[0.09] bg-white/[0.04] px-4 text-sm font-semibold text-zinc-200 transition hover:-translate-y-0.5 hover:border-violet-400/30 hover:bg-violet-400/[0.08] hover:text-white"
          >
            <Download className="h-4 w-4 text-violet-300" />

            Download Report

            <ChevronDown
              className={`h-4 w-4 text-zinc-500 transition-transform ${
                isDownloadMenuOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {isDownloadMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-[calc(100%+10px)] z-30 w-[min(15rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-white/[0.09] bg-[#111116]/95 p-2 shadow-[0_24px_70px_rgba(0,0,0,0.48)] backdrop-blur-xl"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleDownloadPng()}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition hover:bg-white/[0.06]"
              >
                <Download className="h-4 w-4 text-violet-300" />

                <span>
                  <span className="block text-sm font-medium text-white">
                    Download PNG
                  </span>

                  <span className="mt-0.5 block text-xs text-zinc-500">
                    Shareable image report
                  </span>
                </span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => void handleDownloadPdf()}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition hover:bg-white/[0.06]"
              >
                <FileSearch className="h-4 w-4 text-rose-300" />

                <span>
                  <span className="block text-sm font-medium text-white">
                    Download PDF
                  </span>

                  <span className="mt-0.5 block text-xs text-zinc-500">
                    A4 professional report
                  </span>
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ATS Score + Skills Row */}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <ATSBreakdown
          atsScore={analysis.atsScore}
          summary={analysis.summary}
          matchedKeywords={analysis.matchedKeywords}
          missingKeywords={analysis.missingKeywords}
        />

        <SkillMatch
          matchedKeywords={analysis.matchedKeywords}
          missingKeywords={analysis.missingKeywords}
        />
      </div>

      {/* Intelligence Map — full width */}
      <div
        className="relative min-h-[520px] w-full overflow-hidden rounded-3xl border border-zinc-800 bg-[#0a0a10]/80"
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            setSelectedGraphNode(null);
          }
        }}
      >
        <div
          className="relative h-full min-h-[520px] w-full"
          onClick={(event) => event.stopPropagation()}
        >
          <ResumeIntelligenceMap
            analysis={analysis}
            onSkillSelect={() => {}}
            onNodeSelect={(node) => setSelectedGraphNode(node)}
          />
        </div>
      </div>

      {/* Strengths & Improvements */}
      <StrengthsGaps
        strengths={analysis.strengths}
        improvements={analysis.improvements}
      />
    </section>
  </div>
)}

<NodeDetailDrawer
  isOpen={!!selectedGraphNode}
  onClose={() => setSelectedGraphNode(null)}
  selectedNode={selectedGraphNode}
/>

<PricingModal
  isOpen={isPricingModalOpen}
  onClose={() => setIsPricingModalOpen(false)}
  userEmail={currentUserEmail}
  onApiKeySaved={() => {
    setHasCustomApiKey(true);
    setMessage("Custom Gemini API key saved! Unlimited ATS analysis unlocked.");
  }}
/>
      </div>
      <style jsx global>{`
        @keyframes premiumSweep {
          0% {
            transform: translateX(-180%) skewX(-14deg);
            opacity: 0;
          }
          18% {
            opacity: 1;
          }
          78% {
            opacity: 1;
          }
          100% {
            transform: translateX(560%) skewX(-14deg);
            opacity: 0;
          }
        }

        @keyframes softBreath {
          0%,
          100% {
            opacity: 0.72;
          }
          50% {
            opacity: 1;
          }
        }

        @keyframes subtlePulse {
          0%,
          100% {
            transform: scale(1);
          }
          50% {
            transform: scale(1.08);
          }
        }
        @keyframes analyzerOrbOne {
          0%, 100% {
            transform: translate3d(0, 0, 0) scale(1);
          }
          50% {
            transform: translate3d(42px, 26px, 0) scale(1.08);
          }
        }

        @keyframes analyzerOrbTwo {
          0%, 100% {
            transform: translate3d(0, 0, 0) scale(1);
          }
          50% {
            transform: translate3d(-36px, -30px, 0) scale(1.06);
          }
        }

        @keyframes analyzerOrbThree {
          0%, 100% {
            transform: translate3d(0, 0, 0) scale(1);
          }
          50% {
            transform: translate3d(24px, -34px, 0) scale(1.1);
          }
        }

        @keyframes analyzerGridDrift {
          0% {
            transform: translate3d(0, 0, 0);
          }
          100% {
            transform: translate3d(72px, 72px, 0);
          }
        }

        @keyframes analyzerCardFloatOne {
          0%, 100% {
            transform: translate3d(0, 0, 0) rotate(-3deg);
          }
          50% {
            transform: translate3d(14px, -16px, 0) rotate(-1deg);
          }
        }

        @keyframes analyzerCardFloatTwo {
          0%, 100% {
            transform: translate3d(0, 0, 0) rotate(3deg);
          }
          50% {
            transform: translate3d(-16px, 14px, 0) rotate(1deg);
          }
        }

        .analyzer-bg-orb-one {
          animation: analyzerOrbOne 18s ease-in-out infinite;
        }

        .analyzer-bg-orb-two {
          animation: analyzerOrbTwo 22s ease-in-out infinite;
        }

        .analyzer-bg-orb-three {
          animation: analyzerOrbThree 20s ease-in-out infinite;
        }

        .analyzer-grid {
          animation: analyzerGridDrift 28s linear infinite;
        }

        .analyzer-float-card-one {
          animation: analyzerCardFloatOne 12s ease-in-out infinite;
        }

        .analyzer-float-card-two {
          animation: analyzerCardFloatTwo 14s ease-in-out infinite;
        }

        @media (prefers-reduced-motion: reduce) {
          .analyzer-bg-orb,
          .analyzer-grid,
          .analyzer-float-card {
            animation: none !important;
          }
        }
      `}</style>
    </main>
  );
}
