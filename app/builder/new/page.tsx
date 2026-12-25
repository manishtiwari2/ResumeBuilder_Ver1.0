
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSession } from "next-auth/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Download,
  Key,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";

import {
  EntryCard,
  Field,
  SectionError,
  SectionHeader,
  TextAreaField,
} from "@/builder/components/ResumeFormFields";
import { PricingModal } from "@/components/PricingModal";
import {
  createCertification,
  createEducation,
  createExperience,
  createProject,
  hasItemData,
  isValidHttpUrl,
  type CertificationItem,
  type EducationItem,
  type ExperienceItem,
  type ProjectItem,
} from "@/lib/resume-sections";

type BuilderSection =
  | "personal"
  | "education"
  | "experience"
  | "projects"
  | "skills"
  | "certifications";

type FormErrors = {
  fullName?: string;
  email?: string;
  phone?: string;
  education?: string;
  experience?: string;
  projects?: string;
  certifications?: string;
};

const DRAFT_STORAGE_KEY = "ai-resume-builder-draft";
const SAVED_RESUME_ID_KEY = "ai-resume-builder-saved-resume-id";

const createPdfFromJpeg = async (
  jpegBlob: Blob,
  imageWidth: number,
  imageHeight: number,
  links: Array<{ url: string; left: number; top: number; width: number; height: number }> = [],
) => {
  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  const pageWidth = 595.28; // Standard A4 width in points
  const pageHeight = 841.89; // Standard A4 height in points
  
  // Calculate scaling factors to fit image within A4 bounds
  const scale = Math.min(pageWidth / imageWidth, pageHeight / imageHeight);
  const drawWidth = imageWidth * scale;
  const drawHeight = imageHeight * scale;
  const offsetX = (pageWidth - drawWidth) / 2;
  const offsetY = (pageHeight - drawHeight) / 2;

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let byteLength = 0;

  // Append text segment to the output array
  const pushText = (value: string) => {
    const bytes = encoder.encode(value);
    chunks.push(bytes);
    byteLength += bytes.length;
  };

  // Append binary bytes directly (useful for jpeg data)
  const pushBytes = (value: Uint8Array) => {
    chunks.push(value);
    byteLength += value.length;
  };

  // Track byte offsets for the cross-reference (xref) table
  const startObject = (id: number) => {
    offsets[id] = byteLength;
    pushText(`${id} 0 obj\n`);
  };

  // Write PDF magic header
  pushText("%PDF-1.4\n");

  // Root Catalog object referencing the pages tree
  startObject(1);
  pushText("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // Pages tree containing our single page
  startObject(2);
  pushText("<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  // Page layout linking content stream, image resource, and hyperlink annotations
  startObject(3);
  let pageObj = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R`;
  if (links.length > 0) {
    const annotIds = links.map((_, i) => `${6 + i} 0 R`).join(" ");
    pageObj += ` /Annots [${annotIds}]`;
  }
  pageObj += " >>\nendobj\n";
  pushText(pageObj);

  // Embed the high-resolution JPEG binary stream inside the page structure
  startObject(4);
  pushText(
    `<< /Type /XObject /Subtype /Image /Width ${imageWidth} /Height ${imageHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`,
  );
  pushBytes(jpegBytes);
  pushText("\nendstream\nendobj\n");

  // Graphics matrix setup mapping image space size and offset inside standard A4 point bounds
  const content = `q\n${drawWidth.toFixed(2)} 0 0 ${drawHeight.toFixed(2)} ${offsetX.toFixed(2)} ${offsetY.toFixed(2)} cm\n/Im0 Do\nQ\n`;
  const contentBytes = encoder.encode(content);

  startObject(5);
  pushText(`<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushText("endstream\nendobj\n");

  // Map DOM relative link rectangles to the PDF coordinates systems (inverts Y axis)
  links.forEach((link, i) => {
    startObject(6 + i);
    const domWidth = imageWidth / 2;
    const domHeight = imageHeight / 2;
    const scaleX = pageWidth / domWidth;
    const scaleY = pageHeight / domHeight;

    const pdfLeft = link.left * scaleX;
    const pdfTop = (domHeight - (link.top + link.height)) * scaleY;
    const pdfRight = (link.left + link.width) * scaleX;
    const pdfBottom = (domHeight - link.top) * scaleY;

    // Prevent URL string characters from breaking PDF syntax
    const safeUrl = link.url.replace(/[()]/g, "\\$&");

    pushText(
      `<< /Type /Annot /Subtype /Link /Rect [${pdfLeft.toFixed(2)} ${pdfTop.toFixed(2)} ${pdfRight.toFixed(2)} ${pdfBottom.toFixed(2)}] /Border [0 0 0] /A << /S /URI /URI (${safeUrl}) >> >>\nendobj\n`,
    );
  });

  // Write Xref and trailer sections wrapping up the document
  const xrefOffset = byteLength;
  const totalObjects = 5 + links.length;
  pushText(`xref\n0 ${totalObjects + 1}\n0000000000 65535 f \n`);
  for (let index = 1; index <= totalObjects; index += 1) {
    pushText(`${String(offsets[index]).padStart(10, "0")} 00000 n \n`);
  }

  pushText(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`,
  );

  return new Blob(chunks.map((chunk) => Uint8Array.from(chunk)), {
    type: "application/pdf",
  });
};

export default function NewResumePage() {
  const router = useRouter();
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [activeSection, setActiveSection] =
    useState<BuilderSection>("personal");

  const [saveMessage, setSaveMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessageType, setSaveMessageType] = useState<"success" | "error">(
    "success",
  );
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const resumePreviewRef = useRef<HTMLDivElement>(null);
  const resumeContentRef = useRef<HTMLDivElement>(null);
  const [resumeScale, setResumeScale] = useState(1);
  const [formErrors, setFormErrors] = useState<FormErrors>({});
  const [savedResumeId, setSavedResumeId] = useState<string | null>(null);
  const [isImprovingSummary, setIsImprovingSummary] = useState(false);
  const [improvingExperienceId, setImprovingExperienceId] = useState<string | null>(null);
  const [improvingProjectId, setImprovingProjectId] = useState<string | null>(null);
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);
  const [hasCustomApiKey, setHasCustomApiKey] = useState(false);
  const [currentUserEmail, setCurrentUserEmail] = useState<string | null>(null);

  const promptForApiKey = (status: number) => {
    if (status === 429 || status === 503) {
      setIsApiKeyModalOpen(true);
    }
  };

  const handleImproveSummary = async () => {
    const sourceText = summary.trim();

    if (sourceText.length < 10) {
      showSaveMessage(
        "Write at least 10 characters in the summary before using AI.",
        "error",
      );
      return;
    }

    setIsImprovingSummary(true);

    try {
      const response = await fetch("/api/ai/improve", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: sourceText,
          section: "summary",
          jobTitle: jobTitle.trim(),
        }),
      });

      promptForApiKey(response.status);

      const rawResponse = await response.text();

      if (!rawResponse) {
        throw new Error("The AI API returned an empty response.");
      }

      let data: {
        success: boolean;
        message?: string;
        improvedText?: string;
      };

      try {
        data = JSON.parse(rawResponse) as typeof data;
      } catch {
        throw new Error("The AI API returned an invalid response.");
      }

      if (!response.ok || !data.improvedText) {
        throw new Error(data.message || "Unable to improve the summary.");
      }

      setSummary(data.improvedText.trim());
      showSaveMessage("Professional summary improved with AI", "success");
    } catch (error) {
      console.error("Failed to improve summary:", error);
      showSaveMessage(
        error instanceof Error
          ? error.message
          : "Unable to improve the summary right now.",
        "error",
      );
    } finally {
      setIsImprovingSummary(false);
    }
  };

  const improveResumeText = async (
    text: string,
    section: "experience" | "project",
  ) => {
    const response = await fetch("/api/ai/improve", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text,
        section,
        jobTitle: jobTitle.trim(),
      }),
    });

    promptForApiKey(response.status);

    const rawResponse = await response.text();

    if (!rawResponse) {
      throw new Error("The AI API returned an empty response.");
    }

    let data: {
      success: boolean;
      message?: string;
      improvedText?: string;
    };

    try {
      data = JSON.parse(rawResponse) as typeof data;
    } catch {
      throw new Error("The AI API returned an invalid response.");
    }

    if (!response.ok || !data.improvedText) {
      throw new Error(data.message || "Unable to improve this content.");
    }

    return data.improvedText.trim();
  };

  const handleImproveExperience = async (item: ExperienceItem) => {
    const sourceText = item.description.trim();

    if (sourceText.length < 10) {
      showSaveMessage(
        "Write at least 10 characters in the experience description before using AI.",
        "error",
      );
      return;
    }

    setImprovingExperienceId(item.id);

    try {
      const improvedText = await improveResumeText(sourceText, "experience");
      updateExperience(item.id, "description", improvedText);
      showSaveMessage("Experience description improved with AI", "success");
    } catch (error) {
      console.error("Failed to improve experience:", error);
      showSaveMessage(
        error instanceof Error
          ? error.message
          : "Unable to improve the experience right now.",
        "error",
      );
    } finally {
      setImprovingExperienceId(null);
    }
  };

  const handleImproveProject = async (item: ProjectItem) => {
    const sourceText = item.description.trim();

    if (sourceText.length < 10) {
      showSaveMessage(
        "Write at least 10 characters in the project description before using AI.",
        "error",
      );
      return;
    }

    setImprovingProjectId(item.id);

    try {
      const improvedText = await improveResumeText(sourceText, "project");
      updateProject(item.id, "description", improvedText);
      showSaveMessage("Project description improved with AI", "success");
    } catch (error) {
      console.error("Failed to improve project:", error);
      showSaveMessage(
        error instanceof Error
          ? error.message
          : "Unable to improve the project right now.",
        "error",
      );
    } finally {
      setImprovingProjectId(null);
    }
  };

  const [fullName, setFullName] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [summary, setSummary] = useState("");

  const [education, setEducation] = useState<EducationItem[]>([
    {
      id: "education-initial",
      degree: "",
      institution: "",
      startYear: "",
      endYear: "",
    },
  ]);

  const [experience, setExperience] = useState<ExperienceItem[]>([
    {
      id: "experience-initial",
      role: "",
      company: "",
      startDate: "",
      endDate: "",
      description: "",
    },
  ]);

  const [projects, setProjects] = useState<ProjectItem[]>([
    {
      id: "project-initial",
      name: "",
      technologies: "",
      link: "",
      description: "",
    },
  ]);

  const [skills, setSkills] = useState<string[]>([]);
  const [skillInput, setSkillInput] = useState("");

  const [certifications, setCertifications] = useState<CertificationItem[]>([
    {
      id: "certification-initial",
      name: "",
      issuer: "",
      year: "",
      link: "",
    },
  ]);

  useEffect(() => {
    const pendingAiResume = window.localStorage.getItem("pendingAiResumeDraft");

    if (!pendingAiResume) {
      return;
    }

    try {
      const draft = JSON.parse(pendingAiResume) as {
        title?: string;
        fullName?: string;
        email?: string;
        phone?: string;
        jobTitle?: string;
        targetRole?: string;
        summary?: string;
        professionalSummary?: string;
        personalDetails?: {
          fullName?: string;
          email?: string;
          phone?: string;
        };
        education?: unknown;
        experience?: unknown;
        projects?: unknown;
        skills?: unknown;
        certifications?: unknown;
      };

      const toText = (value: unknown) => {
        if (typeof value === "string") {
          return value.trim();
        }

        if (value && typeof value === "object") {
          const record = value as Record<string, unknown>;

          if (typeof record.description === "string") {
            return record.description.trim();
          }

          return Object.values(record)
            .filter((item): item is string => typeof item === "string")
            .map((item) => item.trim())
            .filter(Boolean)
            .join(" · ");
        }

        return "";
      };

      const toTextItems = (value: unknown) => {
        if (Array.isArray(value)) {
          return value.map(toText).filter(Boolean);
        }

        const text = toText(value);
        return text ? [text] : [];
      };

      setFullName(draft.fullName ?? draft.personalDetails?.fullName ?? "");
      setEmail(draft.email ?? draft.personalDetails?.email ?? "");
      setPhone(draft.phone ?? draft.personalDetails?.phone ?? "");
      setJobTitle(draft.jobTitle ?? draft.targetRole ?? "");
      setSummary(draft.summary ?? draft.professionalSummary ?? "");

      const educationItems = toTextItems(draft.education);
      setEducation(
        educationItems.length > 0
          ? educationItems.map((item) => ({
              ...createEducation(),
              degree: item,
            }))
          : [createEducation()],
      );

      const experienceItems = toTextItems(draft.experience);
      setExperience(
        experienceItems.length > 0
          ? experienceItems.map((item) => ({
              ...createExperience(),
              role: draft.jobTitle ?? draft.targetRole ?? "Experience",
              description: item,
            }))
          : [createExperience()],
      );

      const projectItems = toTextItems(draft.projects);
      setProjects(
        projectItems.length > 0
          ? projectItems.map((item, index) => ({
              ...createProject(),
              name: `Project ${index + 1}`,
              description: item,
            }))
          : [createProject()],
      );

      setSkills(
        Array.isArray(draft.skills)
          ? draft.skills.map(toText).filter(Boolean)
          : toText(draft.skills)
              .split(",")
              .map((item) => item.trim())
              .filter(Boolean),
      );

      const certificationItems = toTextItems(draft.certifications);
      setCertifications(
        certificationItems.length > 0
          ? certificationItems.map((item) => ({
              ...createCertification(),
              name: item,
            }))
          : [createCertification()],
      );

      setActiveSection("personal");
    } catch (error) {
      console.error("Unable to load AI resume draft:", error);
    }
  }, []);

  const builderSections: Array<{ id: BuilderSection; label: string }> = [
    { id: "personal", label: "Personal" },
    { id: "education", label: "Education" },
    { id: "experience", label: "Experience" },
    { id: "projects", label: "Projects" },
    { id: "skills", label: "Skills" },
    { id: "certifications", label: "Certifications" },
  ];

  const visibleEducation = useMemo(
    () => education.filter(hasItemData),
    [education],
  );
  const visibleExperience = useMemo(
    () => experience.filter(hasItemData),
    [experience],
  );
  const visibleProjects = useMemo(
    () => projects.filter(hasItemData),
    [projects],
  );
  const visibleCertifications = useMemo(
    () => certifications.filter(hasItemData),
    [certifications],
  );

  useEffect(() => {
    let isMounted = true;

    const verifySession = async () => {
      const session = await getSession();

      if (!isMounted) {
        return;
      }

      if (!session) {
        router.replace("/login");
        return;
      }

      setCurrentUserEmail(session.user?.email ?? null);
      setIsCheckingSession(false);

      try {
        const response = await fetch("/api/user/api-key", { cache: "no-store" });
        const data = await response.json();

        if (isMounted && data.success) {
          setHasCustomApiKey(data.hasKey);
        }
      } catch (error) {
        console.error("Failed to load API key status:", error);
      }
    };

    void verifySession();

    return () => {
      isMounted = false;
    };
  }, [router]);

  useLayoutEffect(() => {
    const preview = resumePreviewRef.current;
    const content = resumeContentRef.current;

    if (!preview || !content) {
      return;
    }

    const fitResumeToOnePage = () => {
      const availableHeight = preview.clientHeight;
      const contentHeight = content.scrollHeight;
      const nextScale = Math.min(1, availableHeight / contentHeight);
      setResumeScale(Number(nextScale.toFixed(3)));
    };

    fitResumeToOnePage();

    const resizeObserver = new ResizeObserver(fitResumeToOnePage);
    resizeObserver.observe(content);
    resizeObserver.observe(preview);

    return () => resizeObserver.disconnect();
  }, [
    fullName,
    jobTitle,
    email,
    phone,
    summary,
    visibleEducation,
    visibleExperience,
    visibleProjects,
    skills,
    visibleCertifications,
  ]);

  const ensureExportReady = () => {
    const errors = validateForm();

    if (Object.keys(errors).length > 0) {
      focusFirstInvalidSection(errors);
      showSaveMessage("Fix the highlighted fields before downloading", "error");
      setDownloadMenuOpen(false);
      return false;
    }

    return true;
  };

  const getResumeFileName = () => {
    const safeName = fullName.trim().replace(/[^a-zA-Z0-9-_]+/g, "-");
    return `${safeName || "resume"}-resume`;
  };

  const getResumeTextLines = () => {
    const lines: string[] = [];
    lines.push(fullName.trim() || "Your Name");
    if (jobTitle.trim()) lines.push(jobTitle.trim());
    lines.push([email.trim(), phone.trim()].filter(Boolean).join(" | "));

    if (summary.trim()) lines.push("", "PROFESSIONAL SUMMARY", summary.trim());

    if (visibleEducation.length > 0) {
      lines.push("", "EDUCATION");
      visibleEducation.forEach((item) => {
        lines.push(`${item.degree} — ${item.institution}`);
        const years = [item.startYear, item.endYear].filter(Boolean).join(" - ");
        if (years) lines.push(years);
      });
    }

    if (visibleExperience.length > 0) {
      lines.push("", "EXPERIENCE");
      visibleExperience.forEach((item) => {
        lines.push(`${item.role} — ${item.company}`);
        const dates = [item.startDate, item.endDate].filter(Boolean).join(" - ");
        if (dates) lines.push(dates);
        if (item.description) lines.push(item.description);
      });
    }

    if (visibleProjects.length > 0) {
      lines.push("", "PROJECTS");
      visibleProjects.forEach((item) => {
        lines.push(item.name);
        if (item.technologies) lines.push(item.technologies);
        if (item.description) lines.push(item.description);
        if (item.link) lines.push(item.link);
      });
    }

    if (skills.length > 0) lines.push("", "SKILLS", skills.join(" • "));

    if (visibleCertifications.length > 0) {
      lines.push("", "CERTIFICATIONS");
      visibleCertifications.forEach((item) => {
        lines.push([item.name, item.issuer, item.year].filter(Boolean).join(" — "));
        if (item.link) lines.push(item.link);
      });
    }

    return lines;
  };

  const downloadBlob = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const exportAsPdf = async () => {
    const previewEl = resumePreviewRef.current;
    const contentEl = resumeContentRef.current;
    if (!previewEl || !contentEl) {
      return;
    }

    const { toJpeg } = await import("html-to-image");

    const originalTransform = contentEl.style.transform;
    const originalWidth = contentEl.style.width;

    // Reset transform scale temporarily to capture at 100% resolution
    contentEl.style.transform = "none";
    contentEl.style.width = "100%";

    try {
      const exportWidth = 794; // Fixed standard A4 width target
      const exportHeight = 1123; // Fixed standard A4 height target
      const exportOptions = {
        backgroundColor: "#ffffff",
        cacheBust: true,
        pixelRatio: 2,
        skipFonts: true,
        width: exportWidth,
        height: exportHeight,
        style: {
          margin: "0",
          boxShadow: "none",
        },
      };

      // Extract links coordinates relative to the preview element
      // Maps active links relative to the bounding box offset
      const previewRect = previewEl.getBoundingClientRect();
      const scaleX = exportWidth / previewRect.width;
      const scaleY = exportHeight / previewRect.height;
      const links = Array.from(previewEl.querySelectorAll("a")).map((aEl) => {
        const rect = aEl.getBoundingClientRect();
        return {
          url: aEl.href,
          left: (rect.left - previewRect.left) * scaleX,
          top: (rect.top - previewRect.top) * scaleY,
          width: rect.width * scaleX,
          height: rect.height * scaleY,
        };
      });

      // Capture image data URL using html-to-image clone system
      const jpegDataUrl = await toJpeg(previewEl, exportOptions);
      const response = await fetch(jpegDataUrl);
      if (!response.ok) {
        throw new Error("Unable to prepare the downloaded file.");
      }
      const jpegBlob = await response.blob();

      // Compile raw JPEG byte stream and link annotations into standard A4 PDF document
      const pdfBlob = await createPdfFromJpeg(
        jpegBlob,
        exportWidth * 2,
        exportHeight * 2,
        links,
      );
      downloadBlob(pdfBlob, `${getResumeFileName()}.pdf`);
    } catch (error) {
      console.error("PDF generation failed:", error);
    } finally {
      // Restore dynamic scale to maintain correct live preview rendering in builder view
      contentEl.style.transform = originalTransform;
      contentEl.style.width = originalWidth;
    }
  };

  const exportAsDocx = async () => {
    const { Document, HeadingLevel, Packer, Paragraph, TextRun } = await import("docx");
    const headingNames = new Set([
      "PROFESSIONAL SUMMARY",
      "EDUCATION",
      "EXPERIENCE",
      "PROJECTS",
      "SKILLS",
      "CERTIFICATIONS",
    ]);

    const children = getResumeTextLines().map((line) => {
      if (headingNames.has(line)) {
        return new Paragraph({
          text: line,
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 220, after: 80 },
        });
      }

      return new Paragraph({
        children: [
          new TextRun({
            text: line,
            bold: line === (fullName.trim() || "Your Name"),
            size: line === (fullName.trim() || "Your Name") ? 32 : 22,
          }),
        ],
        spacing: { after: 80 },
      });
    });

    const file = new Document({ sections: [{ children }] });
    const blob = await Packer.toBlob(file);
    downloadBlob(blob, `${getResumeFileName()}.docx`);
  };

  const exportAsWord = () => {
    const headings = new Set([
      "PROFESSIONAL SUMMARY",
      "EDUCATION",
      "EXPERIENCE",
      "PROJECTS",
      "SKILLS",
      "CERTIFICATIONS",
    ]);

    const body = getResumeTextLines()
      .map((line) => {
        if (headings.has(line)) return `<h2>${line}</h2>`;
        if (line === (fullName.trim() || "Your Name")) return `<h1>${line}</h1>`;
        if (!line) return "<br />";
        return `<p>${line}</p>`;
      })
      .join("");

    const html = `<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;color:#111;line-height:1.45;margin:40px}h1{font-size:28px;margin:0 0 8px}h2{font-size:14px;letter-spacing:1.6px;margin:22px 0 8px;border-bottom:1px solid #bbb;padding-bottom:4px}p{font-size:11pt;margin:4px 0}</style></head><body>${body}</body></html>`;
    downloadBlob(new Blob([html], { type: "application/msword" }), `${getResumeFileName()}.doc`);
  };

  const exportAsPptx = async () => {
    const PptxGenJS = (await import("pptxgenjs")).default;
    const pptx = new PptxGenJS();
    pptx.layout = "LAYOUT_WIDE";
    pptx.author = fullName.trim() || "Resume Builder";
    pptx.subject = "Resume";
    pptx.title = `${fullName.trim() || "Candidate"} Resume`;

    const slide = pptx.addSlide();
    slide.background = { color: "FFFFFF" };
    slide.addText(fullName.trim() || "Your Name", {
      x: 0.6,
      y: 0.45,
      w: 7.4,
      h: 0.45,
      fontFace: "Arial",
      fontSize: 25,
      bold: true,
      color: "111111",
      margin: 0,
    });
    slide.addText([jobTitle.trim(), email.trim(), phone.trim()].filter(Boolean).join("  •  "), {
      x: 0.6,
      y: 0.95,
      w: 11.5,
      h: 0.28,
      fontFace: "Arial",
      fontSize: 10,
      color: "555555",
      margin: 0,
    });
    slide.addText(getResumeTextLines().slice(3).join("\n"), {
      x: 0.6,
      y: 1.35,
      w: 11.8,
      h: 5.5,
      fontFace: "Arial",
      fontSize: 11,
      color: "222222",
      valign: "top",
      margin: 0.05,
    });

    await pptx.writeFile({ fileName: `${getResumeFileName()}.pptx` });
  };

  const handleDownload = async (format: "pdf" | "docx" | "word" | "pptx") => {
    if (!ensureExportReady()) return;

    setDownloadMenuOpen(false);
    showSaveMessage("Preparing download...", "success");

    try {
      if (format === "pdf") await exportAsPdf();
      if (format === "docx") await exportAsDocx();
      if (format === "word") exportAsWord();
      if (format === "pptx") await exportAsPptx();
      showSaveMessage("Download ready", "success");
    } catch {
      showSaveMessage("Download failed. Please try again.", "error");
    }
  };

  useEffect(() => {
    const savedResume = localStorage.getItem(DRAFT_STORAGE_KEY);
    const storedResumeId = localStorage.getItem(SAVED_RESUME_ID_KEY);
    const pendingAiResume = localStorage.getItem("pendingAiResumeDraft");
    setSavedResumeId(storedResumeId);

    if (pendingAiResume || !savedResume) {
      return;
    }

    try {
      const parsedResume = JSON.parse(savedResume);

      setFullName(parsedResume.fullName ?? "");
      setJobTitle(parsedResume.jobTitle ?? "");
      setEmail(parsedResume.email ?? "");
      setPhone(parsedResume.phone ?? "");
      setSummary(parsedResume.summary ?? "");
      setEducation(
        Array.isArray(parsedResume.education) && parsedResume.education.length > 0
          ? parsedResume.education
          : [createEducation()],
      );
      setExperience(
        Array.isArray(parsedResume.experience) &&
          parsedResume.experience.length > 0
          ? parsedResume.experience
          : [createExperience()],
      );
      setProjects(
        Array.isArray(parsedResume.projects) && parsedResume.projects.length > 0
          ? parsedResume.projects
          : [createProject()],
      );
      setSkills(Array.isArray(parsedResume.skills) ? parsedResume.skills : []);
      setCertifications(
        Array.isArray(parsedResume.certifications) &&
          parsedResume.certifications.length > 0
          ? parsedResume.certifications
          : [createCertification()],
      );
    } catch {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    }
  }, []);

  const clearFieldError = (field: keyof FormErrors) => {
    setFormErrors((currentErrors) => ({
      ...currentErrors,
      [field]: undefined,
    }));
  };

  const showSaveMessage = (message: string, type: "success" | "error") => {
    setSaveMessage(message);
    setSaveMessageType(type);

    window.setTimeout(() => {
      setSaveMessage("");
    }, 2800);
  };

  const updateEducation = (
    id: string,
    field: keyof Omit<EducationItem, "id">,
    value: string,
  ) => {
    setEducation((currentItems) =>
      currentItems.map((item) =>
        item.id === id ? { ...item, [field]: value } : item,
      ),
    );
    clearFieldError("education");
  };

  const updateExperience = (
    id: string,
    field: keyof Omit<ExperienceItem, "id">,
    value: string,
  ) => {
    setExperience((currentItems) =>
      currentItems.map((item) =>
        item.id === id ? { ...item, [field]: value } : item,
      ),
    );
    clearFieldError("experience");
  };

  const updateProject = (
    id: string,
    field: keyof Omit<ProjectItem, "id">,
    value: string,
  ) => {
    setProjects((currentItems) =>
      currentItems.map((item) =>
        item.id === id ? { ...item, [field]: value } : item,
      ),
    );
    clearFieldError("projects");
  };

  const updateCertification = (
    id: string,
    field: keyof Omit<CertificationItem, "id">,
    value: string,
  ) => {
    setCertifications((currentItems) =>
      currentItems.map((item) =>
        item.id === id ? { ...item, [field]: value } : item,
      ),
    );
    clearFieldError("certifications");
  };

  const addSkill = () => {
    const normalizedSkill = skillInput.trim();

    if (!normalizedSkill) {
      return;
    }

    const skillAlreadyExists = skills.some(
      (skill) => skill.toLowerCase() === normalizedSkill.toLowerCase(),
    );

    if (!skillAlreadyExists) {
      setSkills((currentSkills) => [...currentSkills, normalizedSkill]);
    }

    setSkillInput("");
  };

  const validateForm = () => {
    const errors: FormErrors = {};
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();

    if (!trimmedName) {
      errors.fullName = "Full name is required.";
    } else if (trimmedName.length < 2) {
      errors.fullName = "Full name must contain at least 2 characters.";
    }

    if (!trimmedEmail) {
      errors.email = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = "Enter a valid email address.";
    }

    if (trimmedPhone) {
      const normalizedPhone = trimmedPhone.replace(/[\s()-]/g, "");
      if (!/^\+?\d{10,15}$/.test(normalizedPhone)) {
        errors.phone = "Enter a valid phone number with 10 to 15 digits.";
      }
    }

    const invalidEducation = visibleEducation.find((item) => {
      const invalidYear = (value: string) =>
        Boolean(value.trim()) && !/^\d{4}$/.test(value.trim());

      const yearOrderIsInvalid =
        /^\d{4}$/.test(item.startYear.trim()) &&
        /^\d{4}$/.test(item.endYear.trim()) &&
        Number(item.startYear) > Number(item.endYear);

      return (
        !item.degree.trim() ||
        !item.institution.trim() ||
        invalidYear(item.startYear) ||
        invalidYear(item.endYear) ||
        yearOrderIsInvalid
      );
    });

    if (invalidEducation) {
      errors.education =
        "For an added education entry, degree and institution are required. Years must use four digits and the end year cannot be earlier than the start year.";
    }

    const invalidExperience = visibleExperience.find(
      (item) => !item.role.trim() || !item.company.trim(),
    );

    if (invalidExperience) {
      errors.experience =
        "For an added experience entry, role and company are required.";
    }

    const invalidProject = visibleProjects.find(
      (item) =>
        !item.name.trim() ||
        (item.link.trim() && !isValidHttpUrl(item.link.trim())),
    );

    if (invalidProject) {
      errors.projects =
        "For an added project, project name is required and the optional link must start with http:// or https://.";
    }

    const invalidCertification = visibleCertifications.find(
      (item) =>
        !item.name.trim() ||
        (item.year.trim() && !/^\d{4}$/.test(item.year.trim())) ||
        (item.link.trim() && !isValidHttpUrl(item.link.trim())),
    );

    if (invalidCertification) {
      errors.certifications =
        "For an added certification, name is required. The optional year must use four digits and the optional link must start with http:// or https://.";
    }

    setFormErrors(errors);
    return errors;
  };

  const focusFirstInvalidSection = (errors: FormErrors) => {
    if (errors.fullName || errors.email || errors.phone) {
      setActiveSection("personal");
    } else if (errors.education) {
      setActiveSection("education");
    } else if (errors.experience) {
      setActiveSection("experience");
    } else if (errors.projects) {
      setActiveSection("projects");
    } else if (errors.certifications) {
      setActiveSection("certifications");
    }
  };

  const handleSaveResume = async () => {
    const errors = validateForm();

    if (Object.keys(errors).length > 0) {
      focusFirstInvalidSection(errors);
      showSaveMessage("Fix the highlighted fields", "error");
      return;
    }

    const resumeDraft = {
      title:
        jobTitle.trim() ||
        (fullName.trim() ? `${fullName.trim()} Resume` : "Untitled Resume"),
      fullName: fullName.trim(),
      jobTitle: jobTitle.trim(),
      email: email.trim(),
      phone: phone.trim(),
      summary: summary.trim(),
      education: visibleEducation,
      experience: visibleExperience,
      projects: visibleProjects,
      skills,
      certifications: visibleCertifications,
    };

    setIsSaving(true);

    try {
      const saveResume = async (
        method: "POST" | "PATCH",
        resumeId?: string,
      ) => {
        const endpoint =
          method === "PATCH" && resumeId
            ? `/api/resumes/${encodeURIComponent(resumeId)}`
            : "/api/resumes";

        const response = await fetch(endpoint, {
          method,
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(resumeDraft),
        });

        const rawResponse = await response.text();

        if (!rawResponse) {
          throw new Error("The resume API returned an empty response.");
        }

        let data: {
          success: boolean;
          message?: string;
          resume?: {
            id: string;
          };
        };

        try {
          data = JSON.parse(rawResponse) as typeof data;
        } catch {
          throw new Error("The resume API returned an invalid response.");
        }

        return { response, data };
      };

      let result = savedResumeId
        ? await saveResume("PATCH", savedResumeId)
        : await saveResume("POST");

      if (savedResumeId && result.response.status === 404) {
        localStorage.removeItem(SAVED_RESUME_ID_KEY);
        setSavedResumeId(null);
        result = await saveResume("POST");
      }

      if (!result.response.ok) {
        throw new Error(result.data.message || "Unable to save the resume.");
      }

      const currentResumeId = result.data.resume?.id;

      if (!currentResumeId) {
        throw new Error("The server did not return the saved resume ID.");
      }

      setSavedResumeId(currentResumeId);
      localStorage.setItem(SAVED_RESUME_ID_KEY, currentResumeId);
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(resumeDraft));

      showSaveMessage(
        savedResumeId && result.response.status !== 201
          ? "Resume updated successfully"
          : "Resume saved to your account",
        "success",
      );
    } catch (error) {
      console.error("Failed to save resume:", error);
      showSaveMessage(
        error instanceof Error
          ? error.message
          : "Unable to connect to the server",
        "error",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleClearDraft = () => {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
    localStorage.removeItem(SAVED_RESUME_ID_KEY);
    setSavedResumeId(null);
    setFullName("");
    setJobTitle("");
    setEmail("");
    setPhone("");
    setSummary("");
    setEducation([createEducation()]);
    setExperience([createExperience()]);
    setProjects([createProject()]);
    setSkills([]);
    setSkillInput("");
    setCertifications([createCertification()]);
    setFormErrors({});
    setActiveSection("personal");
    showSaveMessage("Draft cleared", "success");
  };

  if (isCheckingSession) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-white">
        <p className="text-sm text-zinc-400">Checking your session...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-950 px-5 py-8 text-white">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/builder"
            className="group inline-flex h-11 items-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/80 px-4 text-sm font-semibold text-zinc-300 shadow-[0_12px_30px_rgba(0,0,0,0.2)] transition duration-200 hover:-translate-y-0.5 hover:border-violet-400/30 hover:bg-violet-400/10 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4 text-violet-300 transition-transform duration-200 group-hover:-translate-x-1" />
            Back to Builder
          </Link>

          <div className="flex flex-wrap items-center justify-end gap-3">
            {saveMessage && (
              <span
                className={`text-sm font-medium ${
                  saveMessageType === "success"
                    ? "text-emerald-400"
                    : "text-red-400"
                }`}
              >
                {saveMessage}
              </span>
            )}

            <button
              type="button"
              onClick={() => setIsApiKeyModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-semibold text-zinc-300 transition hover:border-zinc-500 hover:text-white"
            >
              <Key
                className={`h-4 w-4 ${hasCustomApiKey ? "text-emerald-400" : "text-zinc-500"}`}
              />
              {hasCustomApiKey ? "API Key Active" : "Add API Key"}
            </button>

            <button
              type="button"
              onClick={handleClearDraft}
              className="rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-semibold text-zinc-300 transition hover:border-zinc-500 hover:text-white"
            >
              Clear Draft
            </button>

            <button
              type="button"
              onClick={handleSaveResume}
              disabled={isSaving}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {isSaving ? "Saving..." : "Save Draft"}
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  if (!ensureExportReady()) return;
                  setDownloadMenuOpen((current) => !current);
                }}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-200 transition hover:border-zinc-500 hover:bg-zinc-800"
                aria-label="Download resume"
                title="Download resume"
              >
                <Download className="h-4 w-4" />
              </button>

              {downloadMenuOpen && (
                <div className="absolute right-0 top-12 z-30 w-56 overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-900 p-2 shadow-2xl">
                  {[
                    ["pdf", "PDF document"],
                    ["docx", "DOCX document"],
                    ["word", "Word document"],
                    ["pptx", "PowerPoint presentation"],
                  ].map(([format, label]) => (
                    <button
                      key={format}
                      type="button"
                      onClick={() =>
                        handleDownload(
                          format as "pdf" | "docx" | "word" | "pptx",
                        )
                      }
                      className="block w-full rounded-xl px-3 py-2.5 text-left text-sm text-zinc-300 transition hover:bg-zinc-800 hover:text-white"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-8 grid gap-6 lg:h-[calc(100vh-120px)] lg:grid-cols-[420px_1fr]">
          <section className="rounded-3xl glass-card p-6 lg:h-full lg:overflow-y-auto custom-scrollbar">
            <nav className="mb-7 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
              {builderSections.map((section) => (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => setActiveSection(section.id)}
                  className={`rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition-all duration-300 ${
                    activeSection === section.id
                      ? "border-violet-400/50 bg-gradient-to-r from-violet-500/20 to-sky-500/10 text-white shadow-[0_0_20px_rgba(139,92,246,0.15)]"
                      : "border-zinc-800 bg-zinc-950/80 text-zinc-400 hover:border-zinc-600 hover:text-white hover:bg-zinc-900/80"
                  }`}
                >
                  {section.label}
                </button>
              ))}
            </nav>

            {activeSection === "personal" && (
              <div>
                <p className="text-sm uppercase tracking-[0.22em] text-zinc-500">
                  Resume Details
                </p>
                <h1 className="mt-3 text-3xl font-semibold">
                  Personal Information
                </h1>

                <div className="mt-7 space-y-5">
                  <label className="block">
                    <span className="mb-2 block text-sm text-zinc-400">
                      Full name
                    </span>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(event) => {
                        setFullName(event.target.value);
                        clearFieldError("fullName");
                      }}
                      placeholder="Vaibhav Singh"
                      className="w-full rounded-xl border border-zinc-700/60 bg-zinc-950/80 px-4 py-3 outline-none transition-all duration-300 focus:border-violet-400/50 focus:shadow-[0_0_15px_rgba(139,92,246,0.1)] focus:bg-zinc-950"
                    />
                    {formErrors.fullName && (
                      <p className="mt-2 text-sm text-red-400">
                        {formErrors.fullName}
                      </p>
                    )}
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-sm text-zinc-400">
                      Professional title
                    </span>
                    <input
                      type="text"
                      value={jobTitle}
                      onChange={(event) => setJobTitle(event.target.value)}
                      placeholder="Frontend Developer"
                      className="w-full rounded-xl border border-zinc-700/60 bg-zinc-950/80 px-4 py-3 outline-none transition-all duration-300 focus:border-violet-400/50 focus:shadow-[0_0_15px_rgba(139,92,246,0.1)] focus:bg-zinc-950"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-sm text-zinc-400">
                      Email address
                    </span>
                    <input
                      type="email"
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value);
                        clearFieldError("email");
                      }}
                      placeholder="name@example.com"
                      className="w-full rounded-xl border border-zinc-700/60 bg-zinc-950/80 px-4 py-3 outline-none transition-all duration-300 focus:border-violet-400/50 focus:shadow-[0_0_15px_rgba(139,92,246,0.1)] focus:bg-zinc-950"
                    />
                    {formErrors.email && (
                      <p className="mt-2 text-sm text-red-400">
                        {formErrors.email}
                      </p>
                    )}
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-sm text-zinc-400">
                      Phone number
                    </span>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(event) => {
                        setPhone(event.target.value);
                        clearFieldError("phone");
                      }}
                      placeholder="+91 98765 43210"
                      className="w-full rounded-xl border border-zinc-700/60 bg-zinc-950/80 px-4 py-3 outline-none transition-all duration-300 focus:border-violet-400/50 focus:shadow-[0_0_15px_rgba(139,92,246,0.1)] focus:bg-zinc-950"
                    />
                    {formErrors.phone && (
                      <p className="mt-2 text-sm text-red-400">
                        {formErrors.phone}
                      </p>
                    )}
                  </label>

                  <label className="block">
                    <span className="mb-2 block text-sm text-zinc-400">
                      Professional summary
                    </span>
                    <textarea
                      value={summary}
                      onChange={(event) => setSummary(event.target.value)}
                      placeholder="Write a short professional summary..."
                      rows={6}
                      className="w-full resize-none rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 outline-none transition focus:border-zinc-400"
                    />
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={handleImproveSummary}
                        disabled={isImprovingSummary}
                        className="shimmer-btn inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-violet-500/30 bg-violet-500/10 px-3 py-1.5 text-xs font-semibold text-violet-300 transition-all duration-300 hover:bg-violet-500/20 hover:border-violet-400/50 hover:shadow-[0_0_20px_rgba(139,92,246,0.2)] disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isImprovingSummary ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        {isImprovingSummary ? "Improving..." : "Improve with AI"}
                      </button>
                    </div>
                  </label>
                </div>
              </div>
            )}

            {activeSection === "education" && (
              <div>
                <SectionHeader
                  eyebrow="Education"
                  title="Academic background"
                  onAdd={() => setEducation((items) => [...items, createEducation()])}
                  addLabel="Add education"
                />
                <OptionalNote text="Leave this section empty when you do not want education shown." />
                <SectionError message={formErrors.education} />

                <div className="mt-5 space-y-5">
                  {education.map((item, index) => (
                    <EntryCard
                      key={item.id}
                      label={`Education ${index + 1}`}
                      canDelete={education.length > 1}
                      onDelete={() =>
                        setEducation((items) =>
                          items.filter((entry) => entry.id !== item.id),
                        )
                      }
                    >
                      <Field
                        label="Degree or course"
                        value={item.degree}
                        placeholder="B.Tech in Computer Science"
                        onChange={(value) =>
                          updateEducation(item.id, "degree", value)
                        }
                      />
                      <Field
                        label="Institution"
                        value={item.institution}
                        placeholder="University or college name"
                        onChange={(value) =>
                          updateEducation(item.id, "institution", value)
                        }
                      />
                      <div className="grid grid-cols-2 gap-4">
                        <Field
                          label="Start year"
                          value={item.startYear}
                          placeholder="2025"
                          inputMode="numeric"
                          onChange={(value) =>
                            updateEducation(item.id, "startYear", value)
                          }
                        />
                        <Field
                          label="End year"
                          value={item.endYear}
                          placeholder="2029"
                          inputMode="numeric"
                          onChange={(value) =>
                            updateEducation(item.id, "endYear", value)
                          }
                        />
                      </div>
                    </EntryCard>
                  ))}
                </div>
              </div>
            )}

            {activeSection === "experience" && (
              <div>
                <SectionHeader
                  eyebrow="Experience"
                  title="Work history"
                  onAdd={() =>
                    setExperience((items) => [...items, createExperience()])
                  }
                  addLabel="Add experience"
                />
                <OptionalNote text="Leave this section empty when you do not have work experience." />
                <SectionError message={formErrors.experience} />

                <div className="mt-5 space-y-5">
                  {experience.map((item, index) => (
                    <EntryCard
                      key={item.id}
                      label={`Experience ${index + 1}`}
                      canDelete={experience.length > 1}
                      onDelete={() =>
                        setExperience((items) =>
                          items.filter((entry) => entry.id !== item.id),
                        )
                      }
                    >
                      <Field
                        label="Role or position"
                        value={item.role}
                        placeholder="Frontend Developer Intern"
                        onChange={(value) =>
                          updateExperience(item.id, "role", value)
                        }
                      />
                      <Field
                        label="Company or organisation"
                        value={item.company}
                        placeholder="Company name"
                        onChange={(value) =>
                          updateExperience(item.id, "company", value)
                        }
                      />
                      <div className="grid grid-cols-2 gap-4">
                        <Field
                          label="Start date"
                          value={item.startDate}
                          placeholder="Jan 2026"
                          onChange={(value) =>
                            updateExperience(item.id, "startDate", value)
                          }
                        />
                        <Field
                          label="End date"
                          value={item.endDate}
                          placeholder="Present"
                          onChange={(value) =>
                            updateExperience(item.id, "endDate", value)
                          }
                        />
                      </div>
                      <TextAreaField
                        label="Responsibilities and achievements"
                        value={item.description}
                        placeholder="Describe your work, responsibilities, and measurable achievements."
                        onChange={(value) =>
                          updateExperience(item.id, "description", value)
                        }
                        onImprove={() => handleImproveExperience(item)}
                        isImproving={improvingExperienceId === item.id}
                      />
                    </EntryCard>
                  ))}
                </div>
              </div>
            )}

            {activeSection === "projects" && (
              <div>
                <SectionHeader
                  eyebrow="Projects"
                  title="Selected work"
                  onAdd={() => setProjects((items) => [...items, createProject()])}
                  addLabel="Add project"
                />
                <OptionalNote text="Leave this section empty when you do not have a project." />
                <SectionError message={formErrors.projects} />

                <div className="mt-5 space-y-5">
                  {projects.map((item, index) => (
                    <EntryCard
                      key={item.id}
                      label={`Project ${index + 1}`}
                      canDelete={projects.length > 1}
                      onDelete={() =>
                        setProjects((items) =>
                          items.filter((entry) => entry.id !== item.id),
                        )
                      }
                    >
                      <Field
                        label="Project name"
                        value={item.name}
                        placeholder="AI Resume Builder"
                        onChange={(value) =>
                          updateProject(item.id, "name", value)
                        }
                      />
                      <Field
                        label="Technologies"
                        value={item.technologies}
                        placeholder="Next.js, TypeScript, PostgreSQL"
                        onChange={(value) =>
                          updateProject(item.id, "technologies", value)
                        }
                      />
                      <Field
                        label="Project link"
                        type="url"
                        value={item.link}
                        placeholder="https://github.com/username/project"
                        onChange={(value) =>
                          updateProject(item.id, "link", value)
                        }
                      />
                      <TextAreaField
                        label="Description"
                        value={item.description}
                        placeholder="Describe the problem, your contribution, and the result."
                        onChange={(value) =>
                          updateProject(item.id, "description", value)
                        }
                        onImprove={() => handleImproveProject(item)}
                        isImproving={improvingProjectId === item.id}
                      />
                    </EntryCard>
                  ))}
                </div>
              </div>
            )}

            {activeSection === "skills" && (
              <div>
                <p className="text-sm uppercase tracking-[0.2em] text-zinc-500">
                  Skills
                </p>
                <h2 className="mt-2 text-2xl font-semibold">
                  Technical strengths
                </h2>
                <OptionalNote text="Skills are optional, but relevant skills improve ATS matching." />

                <div className="mt-5 flex gap-3">
                  <input
                    type="text"
                    value={skillInput}
                    onChange={(event) => setSkillInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        addSkill();
                      }
                    }}
                    placeholder="JavaScript"
                    className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 outline-none transition focus:border-zinc-400"
                  />
                  <button
                    type="button"
                    onClick={addSkill}
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-black transition hover:bg-zinc-200"
                    aria-label="Add skill"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <p className="mt-3 text-xs leading-5 text-zinc-500">
                  Type one skill and press Enter or use the plus button.
                </p>

                <div className="mt-5 flex flex-wrap gap-2">
                  {skills.length === 0 ? (
                    <p className="text-sm text-zinc-500">No skills added yet.</p>
                  ) : (
                    skills.map((skill) => (
                      <span
                        key={skill}
                        className="inline-flex items-center gap-2 rounded-full border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-200"
                      >
                        {skill}
                        <button
                          type="button"
                          onClick={() =>
                            setSkills((items) =>
                              items.filter((item) => item !== skill),
                            )
                          }
                          className="text-zinc-500 transition hover:text-red-400"
                          aria-label={`Remove ${skill}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </div>
            )}

            {activeSection === "certifications" && (
              <div>
                <SectionHeader
                  eyebrow="Certifications"
                  title="Credentials"
                  onAdd={() =>
                    setCertifications((items) => [
                      ...items,
                      createCertification(),
                    ])
                  }
                  addLabel="Add certification"
                />
                <OptionalNote text="Leave this section empty when you do not have a certification." />
                <SectionError message={formErrors.certifications} />

                <div className="mt-5 space-y-5">
                  {certifications.map((item, index) => (
                    <EntryCard
                      key={item.id}
                      label={`Certification ${index + 1}`}
                      canDelete={certifications.length > 1}
                      onDelete={() =>
                        setCertifications((items) =>
                          items.filter((entry) => entry.id !== item.id),
                        )
                      }
                    >
                      <Field
                        label="Certification name"
                        value={item.name}
                        placeholder="UI/UX Design Certification"
                        onChange={(value) =>
                          updateCertification(item.id, "name", value)
                        }
                      />
                      <Field
                        label="Issuing organisation"
                        value={item.issuer}
                        placeholder="Organisation name"
                        onChange={(value) =>
                          updateCertification(item.id, "issuer", value)
                        }
                      />
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <Field
                          label="Year"
                          value={item.year}
                          placeholder="2026"
                          inputMode="numeric"
                          onChange={(value) =>
                            updateCertification(item.id, "year", value)
                          }
                        />
                        <Field
                          label="Credential link"
                          type="url"
                          value={item.link}
                          placeholder="https://example.com/certificate"
                          onChange={(value) =>
                            updateCertification(item.id, "link", value)
                          }
                        />
                      </div>
                    </EntryCard>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="rounded-3xl glass-card p-5 sm:p-8 lg:h-full lg:overflow-y-auto custom-scrollbar">
            <p className="mb-5 text-sm uppercase tracking-[0.22em] text-zinc-500 animate-fade-in">
              Live Preview
            </p>

            <div
              ref={resumePreviewRef}
              className="resume-preview mx-auto h-[1123px] w-full max-w-[794px] overflow-hidden bg-white px-12 py-11 text-zinc-900 shadow-[0_4px_40px_rgba(0,0,0,0.4)] sm:px-14 sm:py-12"
            >
              <div
                ref={resumeContentRef}
                style={{
                  transform: `scale(${resumeScale})`,
                  transformOrigin: "top left",
                  width: `${100 / resumeScale}%`,
                }}
              >
              <header className="border-b-2 border-[#1a365d] pb-5">
                <h2 className="text-[28px] font-bold leading-tight tracking-[-0.01em] text-[#1a365d]">
                  {fullName || "Your Name"}
                </h2>
                {jobTitle && (
                  <p className="mt-1.5 text-[13px] font-medium uppercase tracking-[0.08em] text-zinc-500">{jobTitle}</p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-x-1.5 text-[10.5px] text-zinc-600">
                  <span>{email || "email@example.com"}</span>
                  {phone && <><span className="text-zinc-300">|</span><span>{phone}</span></>}
                </div>
              </header>

              {summary && (
                <PreviewSection title="Professional Summary">
                  <p className="whitespace-pre-wrap text-[11.5px] leading-[1.55] text-zinc-700">
                    {summary}
                  </p>
                </PreviewSection>
              )}

              {visibleEducation.length > 0 && (
                <PreviewSection title="Education">
                  <div className="space-y-5">
                    {visibleEducation.map((item) => (
                      <div key={item.id}>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-[12px] font-semibold text-zinc-900">{item.degree}</p>
                            <p className="mt-0.5 text-[11px] italic text-zinc-500">
                              {item.institution}
                            </p>
                          </div>
                          {(item.startYear || item.endYear) && (
                            <p className="text-[11px] text-zinc-500">
                              {item.startYear}
                              {item.startYear && item.endYear ? " – " : ""}
                              {item.endYear}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </PreviewSection>
              )}

              {visibleExperience.length > 0 && (
                <PreviewSection title="Experience">
                  <div className="space-y-6">
                    {visibleExperience.map((item) => (
                      <div key={item.id}>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-[12px] font-semibold text-zinc-900">{item.role}</p>
                            <p className="mt-0.5 text-[11px] italic text-zinc-500">
                              {item.company}
                            </p>
                          </div>
                          {(item.startDate || item.endDate) && (
                            <p className="text-[11px] text-zinc-500">
                              {item.startDate}
                              {item.startDate && item.endDate ? " – " : ""}
                              {item.endDate}
                            </p>
                          )}
                        </div>
                        {item.description && (
                          <div className="mt-1.5 space-y-0.5 text-[11.5px] leading-[1.55] text-zinc-700">
                            {item.description.split('\n').filter(Boolean).map((line, i) => (
                              <div key={i} className="flex gap-2">
                                <span className="mt-[6px] h-[4px] w-[4px] shrink-0 rounded-full bg-zinc-500" />
                                <span>{line.replace(/^[-•*]\s*/, '')}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </PreviewSection>
              )}

              {visibleProjects.length > 0 && (
                <PreviewSection title="Projects">
                  <div className="space-y-6">
                    {visibleProjects.map((item) => (
                      <div key={item.id}>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-[12px] font-semibold text-zinc-900">{item.name}</p>
                            {item.technologies && (
                              <p className="mt-0.5 text-[11px] italic text-zinc-500">
                                {item.technologies}
                              </p>
                            )}
                          </div>
                          {item.link && (
                            <a
                              href={item.link}
                              target="_blank"
                              rel="noreferrer"
                              className="text-sm text-zinc-500 underline underline-offset-4"
                            >
                              View project
                            </a>
                          )}
                        </div>
                        {item.description && (
                          <div className="mt-1.5 space-y-0.5 text-[11.5px] leading-[1.55] text-zinc-700">
                            {item.description.split('\n').filter(Boolean).map((line, i) => (
                              <div key={i} className="flex gap-2">
                                <span className="mt-[6px] h-[4px] w-[4px] shrink-0 rounded-full bg-zinc-500" />
                                <span>{line.replace(/^[-•*]\s*/, '')}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </PreviewSection>
              )}

              {skills.length > 0 && (
                <PreviewSection title="Skills">
                  <p className="text-[11.5px] leading-[1.6] text-zinc-700">
                    {skills.join('  •  ')}
                  </p>
                </PreviewSection>
              )}

              {visibleCertifications.length > 0 && (
                <PreviewSection title="Certifications">
                  <div className="space-y-4">
                    {visibleCertifications.map((item) => (
                      <div key={item.id}>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-[12px] font-semibold text-zinc-900">{item.name}</p>
                            {item.issuer && (
                              <p className="mt-0.5 text-[11px] italic text-zinc-500">
                                {item.issuer}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-3 text-sm text-zinc-500">
                            {item.year && <span>{item.year}</span>}
                            {item.link && (
                              <a
                                href={item.link}
                                target="_blank"
                                rel="noreferrer"
                                className="underline underline-offset-4"
                              >
                                Credential
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </PreviewSection>
              )}
              </div>
            </div>
          </section>
        </div>
      </div>

      {isApiKeyModalOpen && (
        <PricingModal
          isOpen
          onClose={() => setIsApiKeyModalOpen(false)}
          userEmail={currentUserEmail}
          onApiKeySaved={() => setHasCustomApiKey(true)}
          onApiKeyRemoved={() => setHasCustomApiKey(false)}
        />
      )}
    </main>
  );
}

function OptionalNote({ text }: { text: string }) {
  return <p className="mt-3 text-sm text-zinc-500">Optional. {text}</p>;
}

function PreviewSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-5">
      <h3 className="border-b-[1.5px] border-[#1a365d] pb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#1a365d]">
        {title}
      </h3>
      <div className="mt-3 text-[11.5px] leading-[1.55]">{children}</div>
    </section>
  );
}