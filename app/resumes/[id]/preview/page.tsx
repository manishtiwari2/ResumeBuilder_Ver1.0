"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { getSession } from "next-auth/react";
import { toJpeg, toPng } from "html-to-image";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Download,
  Edit3,
  FileImage,
  Loader2,
  Printer,
} from "lucide-react";

import {
  normalizeCertifications,
  normalizeEducation,
  normalizeExperience,
  normalizeProjects,
  normalizeSkills,
  type CertificationItem,
  type EducationItem,
  type ExperienceItem,
  type ProjectItem,
} from "@/lib/resume-sections";

/**
 * ──────────────────────────────────────────────────────────────────────────────
 * TYPE DEFINITIONS
 * ──────────────────────────────────────────────────────────────────────────────
 */

type Resume = {
  id: string;
  title: string;
  fullName: string;
  jobTitle: string;
  email: string;
  phone: string;
  summary: string;
  education: EducationItem[];
  experience: ExperienceItem[];
  projects: ProjectItem[];
  skills: string[];
  certifications: CertificationItem[];
};

type ResumeResponse = {
  success: boolean;
  message?: string;
  resume?: Resume;
};

/**
 * ──────────────────────────────────────────────────────────────────────────────
 * HELPER UTILITIES
 * ──────────────────────────────────────────────────────────────────────────────
 */

/**
 * Downloads a generated file blob inside the user's browser.
 */
const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
};

/**
 * Safely fetches data URL string and converts it to a standard Blob object.
 */
const dataUrlToBlob = async (dataUrl: string) => {
  const response = await fetch(dataUrl);

  if (!response.ok) {
    throw new Error("Unable to prepare the downloaded file.");
  }

  return response.blob();
};

/**
 * Generates a valid PDF/1.4 binary stream programmatically.
 * Embeds the high-resolution JPEG image directly as an XObject stream (/DCTDecode)
 * and maps all document hyperlinks as clickable URI Annotations (/Annots).
 */
const createPdfFromJpeg = async (
  jpegBlob: Blob,
  imageWidth: number,
  imageHeight: number,
  links: Array<{ url: string; left: number; top: number; width: number; height: number }> = [],
) => {
  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
  const pageWidth = 595.28; // Standard A4 width in PostScript points
  const pageHeight = 841.89; // Standard A4 height in PostScript points
  
  // Fit image to page bounds maintaining aspect ratio
  const scale = Math.min(pageWidth / imageWidth, pageHeight / imageHeight);
  const drawWidth = imageWidth * scale;
  const drawHeight = imageHeight * scale;
  const offsetX = (pageWidth - drawWidth) / 2;
  const offsetY = (pageHeight - drawHeight) / 2;

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let byteLength = 0;

  // Appends textual string to the PDF builder buffer
  const pushText = (value: string) => {
    const bytes = encoder.encode(value);
    chunks.push(bytes);
    byteLength += bytes.length;
  };

  // Appends raw binary bytes (like image streams) to the PDF buffer
  const pushBytes = (value: Uint8Array) => {
    chunks.push(value);
    byteLength += value.length;
  };

  // Marks the beginning of a PDF object definition for the cross-reference table (xref)
  const startObject = (id: number) => {
    offsets[id] = byteLength;
    pushText(`${id} 0 obj\n`);
  };

  // 1. Write standard PDF header
  pushText("%PDF-1.4\n");

  // 2. Catalog object referencing the root pages collection
  startObject(1);
  pushText("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // 3. Pages registry object holding the layout list
  startObject(2);
  pushText("<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

  // 4. Page structure descriptor linking content, resources, and optional hyperlinks
  startObject(3);
  let pageObj = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R`;
  if (links.length > 0) {
    const annotIds = links.map((_, i) => `${6 + i} 0 R`).join(" ");
    pageObj += ` /Annots [${annotIds}]`;
  }
  pageObj += " >>\nendobj\n";
  pushText(pageObj);

  // 5. Image metadata dictionary and binary stream embedding
  startObject(4);
  pushText(
    `<< /Type /XObject /Subtype /Image /Width ${imageWidth} /Height ${imageHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`,
  );
  pushBytes(jpegBytes);
  pushText("\nendstream\nendobj\n");

  // 6. Graphics command stream mapping coordinates to render the image properly
  const content = `q\n${drawWidth.toFixed(2)} 0 0 ${drawHeight.toFixed(2)} ${offsetX.toFixed(2)} ${offsetY.toFixed(2)} cm\n/Im0 Do\nQ\n`;
  const contentBytes = encoder.encode(content);

  startObject(5);
  pushText(`<< /Length ${contentBytes.length} >>\nstream\n`);
  pushBytes(contentBytes);
  pushText("endstream\nendobj\n");

  // 7. Write interactive Hyperlink Annotations mapping DOM bounding coordinates to the PDF layout
  links.forEach((link, i) => {
    startObject(6 + i);
    const domWidth = imageWidth / 2;
    const domHeight = imageHeight / 2;
    
    // Scale ratios translating DOM pixel space to PDF layout point space
    const scaleX = pageWidth / domWidth;
    const scaleY = pageHeight / domHeight;

    // PDF coordinate system originates from the bottom-left corner of standard pages
    const pdfLeft = link.left * scaleX;
    const pdfTop = (domHeight - (link.top + link.height)) * scaleY;
    const pdfRight = (link.left + link.width) * scaleX;
    const pdfBottom = (domHeight - link.top) * scaleY;

    // Escape any parenthesis inside the URI to prevent corrupting PDF syntax
    const safeUrl = link.url.replace(/[()]/g, "\\$&");

    pushText(
      `<< /Type /Annot /Subtype /Link /Rect [${pdfLeft.toFixed(2)} ${pdfTop.toFixed(2)} ${pdfRight.toFixed(2)} ${pdfBottom.toFixed(2)}] /Border [0 0 0] /A << /S /URI /URI (${safeUrl}) >> >>\nendobj\n`,
    );
  });

  // 8. Output cross-reference table (xref) for quick file index lookups
  const xrefOffset = byteLength;
  const totalObjects = 5 + links.length;
  pushText(`xref\n0 ${totalObjects + 1}\n0000000000 65535 f \n`);
  for (let index = 1; index <= totalObjects; index += 1) {
    pushText(`${String(offsets[index]).padStart(10, "0")} 00000 n \n`);
  }

  // 9. Conclude PDF stream with file trailer structure
  pushText(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`,
  );

  return new Blob(chunks.map((chunk) => Uint8Array.from(chunk)), {
    type: "application/pdf",
  });
};

// Wraps each resume section with the shared heading style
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

/**
 * ──────────────────────────────────────────────────────────────────────────────
 * PAGE COMPONENT
 * ──────────────────────────────────────────────────────────────────────────────
 */

export default function ResumePreviewPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const previewRef = useRef<HTMLElement | null>(null);
  const autoDownloadStartedRef = useRef(false);
  const resumeId = params.id;

  const [resume, setResume] = useState<Resume | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [isDownloading, setIsDownloading] = useState(false);

  // Navigates back, defaulting to the resume management workspace dashboard
  const handleBack = () => {
    if (window.history.length > 1) {
      router.back();
      return;
    }

    router.push("/resumes");
  };

  // Load the requested resume from user's account database on mount
  useEffect(() => {
    let isMounted = true;

    const loadResume = async () => {
      try {
        const session = await getSession();

        if (!session) {
          router.replace("/login");
          return;
        }

        const response = await fetch(`/api/resumes/${encodeURIComponent(resumeId)}`, {
          method: "GET",
          cache: "no-store",
        });

        const rawResponse = await response.text();

        if (!rawResponse) {
          throw new Error("The resume API returned an empty response.");
        }

        const data = JSON.parse(rawResponse) as ResumeResponse;

        if (!response.ok || !data.resume) {
          throw new Error(data.message || "Unable to load this resume.");
        }

        if (isMounted) {
          setResume({
            ...data.resume,
            education: normalizeEducation(data.resume.education),
            experience: normalizeExperience(data.resume.experience),
            projects: normalizeProjects(data.resume.projects),
            skills: normalizeSkills(data.resume.skills),
            certifications: normalizeCertifications(data.resume.certifications),
          });
        }
      } catch (error) {
        console.error("Failed to load resume preview:", error);

        if (isMounted) {
          setMessage(
            error instanceof Error
              ? error.message
              : "Unable to load this resume preview.",
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void loadResume();

    return () => {
      isMounted = false;
    };
  }, [resumeId, router]);

  // Captures the DOM layout, transforms coordinates, and triggers PNG or interactive PDF download
  const downloadResume = async (format: "png" | "pdf") => {
    if (!previewRef.current || !resume || isDownloading) {
      return;
    }

    try {
      setIsDownloading(true);
      setMessage("");

      // Ensure all web fonts are fully loaded to avoid missing typographic features in screenshot
      await document.fonts.ready;

      const element = previewRef.current;
      const exportWidth = element.scrollWidth;
      const exportHeight = element.scrollHeight;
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
      
      const safeTitle = (resume.title || resume.fullName || "resume")
        .trim()
        .replace(/[^a-z0-9]+/gi, "-")
        .replace(/^-+|-+$/g, "")
        .toLowerCase();

      // Handle PNG exports
      if (format === "png") {
        const pngDataUrl = await toPng(element, exportOptions);
        const pngBlob = await dataUrlToBlob(pngDataUrl);
        downloadBlob(pngBlob, `${safeTitle || "resume"}.png`);
        return;
      }

      // Handle interactive PDF exports:
      // 1. Gather all local clickable links (a) coordinates inside the relative DOM element context
      const previewRect = element.getBoundingClientRect();
      const scaleX = exportWidth / previewRect.width;
      const scaleY = exportHeight / previewRect.height;
      const links = Array.from(element.querySelectorAll("a")).map((aEl) => {
        const rect = aEl.getBoundingClientRect();
        return {
          url: aEl.href,
          left: (rect.left - previewRect.left) * scaleX,
          top: (rect.top - previewRect.top) * scaleY,
          width: rect.width * scaleX,
          height: rect.height * scaleY,
        };
      });

      // 2. Take high-fidelity JPEG screenshot representing the styled DOM tree
      const jpegDataUrl = await toJpeg(element, {
        ...exportOptions,
        quality: 0.95,
      });
      const jpegBlob = await dataUrlToBlob(jpegDataUrl);

      // 3. Compile the PDF containing the embedded image and interactive links
      const pdfBlob = await createPdfFromJpeg(
        jpegBlob,
        exportWidth * 2,
        exportHeight * 2,
        links,
      );
      downloadBlob(pdfBlob, `${safeTitle || "resume"}.pdf`);
    } catch (error) {
      console.error("Resume download failed:", error);
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to download this resume.",
      );
    } finally {
      setIsDownloading(false);
    }
  };

  // Triggers auto-downloads if specified in routing queries (e.g. ?download=pdf)
  useEffect(() => {
    const requestedFormat = searchParams.get("download");

    if (
      !resume ||
      autoDownloadStartedRef.current ||
      (requestedFormat !== "png" && requestedFormat !== "pdf")
    ) {
      return;
    }

    autoDownloadStartedRef.current = true;
    const timer = window.setTimeout(() => {
      void downloadResume(requestedFormat);
      router.replace(`/resumes/${encodeURIComponent(resume.id)}/preview`);
    }, 250);

    return () => window.clearTimeout(timer);
  }, [resume, router, searchParams]);

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-white">
        <div className="flex items-center gap-3 text-sm text-zinc-400">
          <Loader2 className="h-5 w-5 animate-spin" />
          Loading resume preview...
        </div>
      </main>
    );
  }

  if (!resume) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 px-5 text-white">
        <div className="w-full max-w-lg rounded-3xl border border-red-500/20 bg-red-500/10 p-6 text-center">
          <p className="text-sm text-red-300">
            {message || "Resume not found."}
          </p>
          <button
            type="button"
            onClick={handleBack}
            className="mt-5 inline-flex items-center gap-2 rounded-xl border border-zinc-700 px-4 py-2 text-sm text-zinc-200 transition hover:bg-zinc-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Go back
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-950 px-4 py-6 text-white print:bg-white print:p-0">
      <div className="mx-auto max-w-5xl">
        {/* Workspace Toolbar Controls */}
        <div className="mb-6 flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-2 text-sm text-zinc-400 transition hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Go back
          </button>

          <div className="flex flex-wrap gap-2">
            <Link
              href={`/builder/${resume.id}`}
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2 text-sm font-medium text-zinc-200 transition hover:border-zinc-500 hover:bg-zinc-900"
            >
              <Edit3 className="h-4 w-4" />
              Edit
            </Link>
            <button
              type="button"
              onClick={() => void downloadResume("png")}
              disabled={isDownloading}
              className="inline-flex items-center gap-2 rounded-xl border border-violet-400/25 bg-violet-400/10 px-4 py-2 text-sm font-medium text-violet-100 transition hover:border-violet-300/40 hover:bg-violet-400/20 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isDownloading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileImage className="h-4 w-4" />
              )}
              Download PNG
            </button>

            <button
              type="button"
              onClick={() => void downloadResume("pdf")}
              disabled={isDownloading}
              className="inline-flex items-center gap-2 rounded-xl border border-sky-400/25 bg-sky-400/10 px-4 py-2 text-sm font-medium text-sky-100 transition hover:border-sky-300/40 hover:bg-sky-400/20 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isDownloading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Download PDF
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-black transition hover:bg-zinc-200"
            >
              <Printer className="h-4 w-4" />
              Print / Save PDF
            </button>
          </div>
        </div>
        {message && (
          <div className="mx-auto mb-4 max-w-[820px] rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300 print:hidden">
            {message}
          </div>
        )}
        
        {/* Rendered A4 Printable Area */}
        <article
          ref={previewRef}
          className="resume-preview mx-auto min-h-[1120px] max-w-[820px] bg-white px-12 py-11 text-zinc-900 shadow-[0_4px_40px_rgba(0,0,0,0.4)] print:min-h-0 print:max-w-none print:shadow-none sm:px-14 sm:py-12"
        >
          <header className="border-b-2 border-[#1a365d] pb-5">
            <h1 className="text-[28px] font-bold leading-tight tracking-[-0.01em] text-[#1a365d]" style={{ fontFamily: 'var(--font-playfair), Georgia, serif' }}>
              {resume.fullName || "Unnamed Candidate"}
            </h1>
            {resume.jobTitle && (
              <p className="mt-1.5 text-[13px] font-medium uppercase tracking-[0.08em] text-zinc-500">
                {resume.jobTitle}
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-x-1.5 text-[10.5px] text-zinc-600">
              {resume.email && <span>{resume.email}</span>}
              {resume.phone && <><span className="text-zinc-300">|</span><span>{resume.phone}</span></>}
            </div>
          </header>

          {resume.summary && (
            <PreviewSection title="Professional Summary">
              <p className="whitespace-pre-wrap text-[11.5px] leading-[1.55] text-zinc-700">
                {resume.summary}
              </p>
            </PreviewSection>
          )}

          {/* Education Section */}
          {resume.education.length > 0 && (
            <PreviewSection title="Education">
              <div className="space-y-5">
                {resume.education.map((item, index) => (
                  <div key={item.id || index}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        {item.degree && <p className="text-[12px] font-semibold text-zinc-900">{item.degree}</p>}
                        {item.institution && (
                          <p className="mt-0.5 text-[11px] italic text-zinc-500">
                            {item.institution}
                          </p>
                        )}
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

          {/* Experience Section */}
          {resume.experience.length > 0 && (
            <PreviewSection title="Experience">
              <div className="space-y-6">
                {resume.experience.map((item, index) => (
                  <div key={item.id || index}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        {item.role && <p className="text-[12px] font-semibold text-zinc-900">{item.role}</p>}
                        {item.company && (
                          <p className="mt-0.5 text-[11px] italic text-zinc-500">
                            {item.company}
                          </p>
                        )}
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

          {/* Projects Section */}
          {resume.projects.length > 0 && (
            <PreviewSection title="Projects">
              <div className="space-y-6">
                {resume.projects.map((item, index) => (
                  <div key={item.id || index}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        {item.name && <p className="text-[12px] font-semibold text-zinc-900">{item.name}</p>}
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

          {/* Skills Section */}
          {resume.skills.length > 0 && (
            <PreviewSection title="Skills">
              <p className="text-[11.5px] leading-[1.6] text-zinc-700">
                {resume.skills.join('  •  ')}
              </p>
            </PreviewSection>
          )}

          {/* Certifications Section */}
          {resume.certifications.length > 0 && (
            <PreviewSection title="Certifications">
              <div className="space-y-4">
                {resume.certifications.map((item, index) => (
                  <div key={item.id || index}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        {item.name && <p className="text-[12px] font-semibold text-zinc-900">{item.name}</p>}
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
        </article>
      </div>
    </main>
  );
}
