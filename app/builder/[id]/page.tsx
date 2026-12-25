"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { getSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { ArrowLeft, Loader2, Save } from "lucide-react";

import {
  EntryCard,
  Field,
  SectionError,
  SectionHeader,
  TextAreaField,
} from "@/builder/components/ResumeFormFields";
import {
  createCertification,
  createEducation,
  createExperience,
  createProject,
  hasItemData,
  isValidHttpUrl,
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

type ResumeSections = {
  education: EducationItem[];
  experience: ExperienceItem[];
  projects: ProjectItem[];
  certifications: CertificationItem[];
};

type SectionKey = keyof ResumeSections;

type ResumeForm = ResumeSections & {
  title: string;
  fullName: string;
  jobTitle: string;
  email: string;
  phone: string;
  summary: string;
  skills: string[];
};

type ResumeResponse = {
  success: boolean;
  message?: string;
  resume?: ResumeForm & {
    id: string;
  };
};

const emptyResume: ResumeForm = {
  title: "Untitled Resume",
  fullName: "",
  jobTitle: "",
  email: "",
  phone: "",
  summary: "",
  education: [],
  experience: [],
  projects: [],
  skills: [],
  certifications: [],
};

export default function EditResumePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const resumeId = params.id;

  const [form, setForm] = useState<ResumeForm>(emptyResume);
  const [skillsText, setSkillsText] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [linkErrors, setLinkErrors] = useState<{
    projects?: string;
    certifications?: string;
  }>({});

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

        const data = (await response.json()) as ResumeResponse;

        if (!response.ok || !data.resume) {
          throw new Error(data.message || "Unable to load this resume.");
        }

        if (!isMounted) {
          return;
        }

        const loadedResume = data.resume;

        setForm({
          title: loadedResume.title || "Untitled Resume",
          fullName: loadedResume.fullName || "",
          jobTitle: loadedResume.jobTitle || "",
          email: loadedResume.email || "",
          phone: loadedResume.phone || "",
          summary: loadedResume.summary || "",
          education: normalizeEducation(loadedResume.education),
          experience: normalizeExperience(loadedResume.experience),
          projects: normalizeProjects(loadedResume.projects),
          skills: normalizeSkills(loadedResume.skills),
          certifications: normalizeCertifications(loadedResume.certifications),
        });

        setSkillsText(normalizeSkills(loadedResume.skills).join("\n"));
      } catch (error) {
        console.error("Failed to load resume:", error);

        if (isMounted) {
          setIsError(true);
          setMessage(
            error instanceof Error
              ? error.message
              : "Unable to load this resume.",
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

  const updateField = (
    field: Exclude<keyof ResumeForm, SectionKey | "skills">,
    value: string,
  ) => {
    setForm((currentForm) => ({
      ...currentForm,
      [field]: value,
    }));
  };

  const addItem = <K extends SectionKey>(
    section: K,
    item: ResumeSections[K][number],
  ) => {
    setForm((currentForm) => ({
      ...currentForm,
      [section]: [...currentForm[section], item],
    }));
  };

  const updateItem = <K extends SectionKey>(
    section: K,
    id: string,
    changes: Partial<ResumeSections[K][number]>,
  ) => {
    setForm((currentForm) => ({
      ...currentForm,
      [section]: currentForm[section].map((item) =>
        item.id === id ? { ...item, ...changes } : item,
      ),
    }));
  };

  const removeItem = (section: SectionKey, id: string) => {
    setForm((currentForm) => ({
      ...currentForm,
      [section]: currentForm[section].filter((item) => item.id !== id),
    }));
  };

  const parseArrayField = (value: string) =>
    value
      .split("\n")
      .map((item) => item.trim())
      .filter(Boolean);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setMessage("");
    setIsError(false);

    const requiredFields = [
      ["Resume title", form.title],
      ["Full name", form.fullName],
      ["Email", form.email],
      ["Phone", form.phone],
    ] as const;

    const missingField = requiredFields.find(([, value]) => !value.trim());

    if (missingField) {
      setIsSaving(false);
      setIsError(true);
      setMessage(`${missingField[0]} is required.`);
      return;
    }

    const hasInvalidLink = (items: Array<{ link: string }>) =>
      items.some(({ link }) => link.trim() && !isValidHttpUrl(link.trim()));
    const linkMessage = "Links must start with http:// or https://.";
    const newLinkErrors = {
      projects: hasInvalidLink(form.projects) ? linkMessage : undefined,
      certifications: hasInvalidLink(form.certifications)
        ? linkMessage
        : undefined,
    };

    setLinkErrors(newLinkErrors);

    if (newLinkErrors.projects || newLinkErrors.certifications) {
      setIsSaving(false);
      setIsError(true);
      setMessage(linkMessage);
      return;
    }

    try {
      const payload: ResumeForm = {
        ...form,
        title: form.title.trim() || "Untitled Resume",
        fullName: form.fullName.trim(),
        jobTitle: form.jobTitle.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        summary: form.summary.trim(),
        education: form.education.filter(hasItemData),
        experience: form.experience.filter(hasItemData),
        projects: form.projects.filter(hasItemData),
        skills: parseArrayField(skillsText),
        certifications: form.certifications.filter(hasItemData),
      };

      const response = await fetch(`/api/resumes/${encodeURIComponent(resumeId)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = (await response.json()) as ResumeResponse;

      if (!response.ok) {
        throw new Error(data.message || "Unable to update this resume.");
      }

      setMessage("Resume updated successfully.");
      setIsError(false);

      window.setTimeout(() => {
        router.push("/resumes");
        router.refresh();
      }, 700);
    } catch (error) {
      console.error("Failed to update resume:", error);
      setIsError(true);
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to update this resume.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 text-white">
        <div className="flex items-center gap-3 text-sm text-zinc-400">
          <Loader2 className="h-5 w-5 animate-spin" />
          Loading resume...
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-950 px-5 py-8 text-white">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-col gap-5 border-b border-zinc-800 pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Link
              href="/resumes"
              className="inline-flex items-center gap-2 text-sm text-zinc-400 transition hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to resumes
            </Link>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight">
              Edit resume
            </h1>
            <p className="mt-3 text-sm leading-6 text-zinc-400">
              Update the saved information and keep the same database record.
            </p>
          </div>
        </div>

        {message && (
          <div
            className={`mt-6 rounded-2xl border px-4 py-3 text-sm ${
              isError
                ? "border-red-500/30 bg-red-500/10 text-red-300"
                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
            }`}
          >
            {message}
          </div>
        )}

        <p className="mt-6 text-xs text-zinc-500">
          Fields marked with <span className="font-semibold text-red-400">*</span> are mandatory.
        </p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-6">
          <section className="grid gap-5 rounded-3xl border border-zinc-800 bg-zinc-900/70 p-6 md:grid-cols-2">
            <label className="block md:col-span-2">
              <span className="mb-2 block text-sm font-medium text-zinc-300">
                Resume title <span className="text-red-400">*</span>
              </span>
              <input
                required
                value={form.title}
                onChange={(event) => updateField("title", event.target.value)}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 outline-none transition focus:border-zinc-400"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-zinc-300">
                Full name <span className="text-red-400">*</span>
              </span>
              <input
                required
                value={form.fullName}
                onChange={(event) => updateField("fullName", event.target.value)}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 outline-none transition focus:border-zinc-400"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-zinc-300">
                Job title
              </span>
              <input
                value={form.jobTitle}
                onChange={(event) => updateField("jobTitle", event.target.value)}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 outline-none transition focus:border-zinc-400"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-zinc-300">
                Email <span className="text-red-400">*</span>
              </span>
              <input
                required
                type="email"
                value={form.email}
                onChange={(event) => updateField("email", event.target.value)}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 outline-none transition focus:border-zinc-400"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-sm font-medium text-zinc-300">
                Phone <span className="text-red-400">*</span>
              </span>
              <input
                required
                value={form.phone}
                onChange={(event) => updateField("phone", event.target.value)}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 outline-none transition focus:border-zinc-400"
              />
            </label>

            <label className="block md:col-span-2">
              <span className="mb-2 block text-sm font-medium text-zinc-300">
                Professional summary
              </span>
              <textarea
                rows={6}
                value={form.summary}
                onChange={(event) => updateField("summary", event.target.value)}
                className="w-full resize-y rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 outline-none transition focus:border-zinc-400"
              />
            </label>
          </section>

          <section className="rounded-3xl border border-zinc-800 bg-zinc-900/70 p-6">
            <SectionHeader
              eyebrow="Education"
              title="Academic background"
              onAdd={() => addItem("education", createEducation())}
              addLabel="Add education"
            />
            <div className="mt-5 space-y-5 empty:hidden">
              {form.education.map((item, index) => (
                <EntryCard
                  key={item.id}
                  label={`Education ${index + 1}`}
                  canDelete
                  onDelete={() => removeItem("education", item.id)}
                >
                  <Field
                    label="Degree or course"
                    value={item.degree}
                    placeholder="B.Tech in Computer Science"
                    onChange={(value) =>
                      updateItem("education", item.id, { degree: value })
                    }
                  />
                  <Field
                    label="Institution"
                    value={item.institution}
                    placeholder="University or college name"
                    onChange={(value) =>
                      updateItem("education", item.id, { institution: value })
                    }
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <Field
                      label="Start year"
                      value={item.startYear}
                      placeholder="2025"
                      inputMode="numeric"
                      onChange={(value) =>
                        updateItem("education", item.id, { startYear: value })
                      }
                    />
                    <Field
                      label="End year"
                      value={item.endYear}
                      placeholder="2029"
                      inputMode="numeric"
                      onChange={(value) =>
                        updateItem("education", item.id, { endYear: value })
                      }
                    />
                  </div>
                </EntryCard>
              ))}
            </div>
          </section>

          <section className="rounded-3xl border border-zinc-800 bg-zinc-900/70 p-6">
            <SectionHeader
              eyebrow="Experience"
              title="Work experience"
              onAdd={() => addItem("experience", createExperience())}
              addLabel="Add experience"
            />
            <div className="mt-5 space-y-5 empty:hidden">
              {form.experience.map((item, index) => (
                <EntryCard
                  key={item.id}
                  label={`Experience ${index + 1}`}
                  canDelete
                  onDelete={() => removeItem("experience", item.id)}
                >
                  <Field
                    label="Role"
                    value={item.role}
                    placeholder="Frontend Intern"
                    onChange={(value) =>
                      updateItem("experience", item.id, { role: value })
                    }
                  />
                  <Field
                    label="Company"
                    value={item.company}
                    placeholder="Company name"
                    onChange={(value) =>
                      updateItem("experience", item.id, { company: value })
                    }
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <Field
                      label="Start date"
                      value={item.startDate}
                      placeholder="May 2026"
                      onChange={(value) =>
                        updateItem("experience", item.id, { startDate: value })
                      }
                    />
                    <Field
                      label="End date"
                      value={item.endDate}
                      placeholder="Present"
                      onChange={(value) =>
                        updateItem("experience", item.id, { endDate: value })
                      }
                    />
                  </div>
                  <TextAreaField
                    label="Description"
                    value={item.description}
                    placeholder="What you built, tools used and results"
                    onChange={(value) =>
                      updateItem("experience", item.id, { description: value })
                    }
                  />
                </EntryCard>
              ))}
            </div>
          </section>

          <section className="rounded-3xl border border-zinc-800 bg-zinc-900/70 p-6">
            <SectionHeader
              eyebrow="Projects"
              title="Selected projects"
              onAdd={() => addItem("projects", createProject())}
              addLabel="Add project"
            />
            <SectionError message={linkErrors.projects} />
            <div className="mt-5 space-y-5 empty:hidden">
              {form.projects.map((item, index) => (
                <EntryCard
                  key={item.id}
                  label={`Project ${index + 1}`}
                  canDelete
                  onDelete={() => removeItem("projects", item.id)}
                >
                  <Field
                    label="Project name"
                    value={item.name}
                    placeholder="Resume Builder"
                    onChange={(value) =>
                      updateItem("projects", item.id, { name: value })
                    }
                  />
                  <Field
                    label="Technologies"
                    value={item.technologies}
                    placeholder="React, Node.js, PostgreSQL"
                    onChange={(value) =>
                      updateItem("projects", item.id, { technologies: value })
                    }
                  />
                  <Field
                    label="Project link"
                    value={item.link}
                    placeholder="https://"
                    onChange={(value) =>
                      updateItem("projects", item.id, { link: value })
                    }
                  />
                  <TextAreaField
                    label="Description"
                    value={item.description}
                    placeholder="What the project does and what you built"
                    onChange={(value) =>
                      updateItem("projects", item.id, { description: value })
                    }
                  />
                </EntryCard>
              ))}
            </div>
          </section>

          <section className="rounded-3xl border border-zinc-800 bg-zinc-900/70 p-6">
            <SectionHeader
              eyebrow="Certifications"
              title="Certifications"
              onAdd={() => addItem("certifications", createCertification())}
              addLabel="Add certification"
            />
            <SectionError message={linkErrors.certifications} />
            <div className="mt-5 space-y-5 empty:hidden">
              {form.certifications.map((item, index) => (
                <EntryCard
                  key={item.id}
                  label={`Certification ${index + 1}`}
                  canDelete
                  onDelete={() => removeItem("certifications", item.id)}
                >
                  <Field
                    label="Certification name"
                    value={item.name}
                    placeholder="UI/UX Design"
                    onChange={(value) =>
                      updateItem("certifications", item.id, { name: value })
                    }
                  />
                  <Field
                    label="Issuer"
                    value={item.issuer}
                    placeholder="Issuing organization"
                    onChange={(value) =>
                      updateItem("certifications", item.id, { issuer: value })
                    }
                  />
                  <Field
                    label="Year"
                    value={item.year}
                    placeholder="2026"
                    inputMode="numeric"
                    onChange={(value) =>
                      updateItem("certifications", item.id, { year: value })
                    }
                  />
                  <Field
                    label="Credential link"
                    value={item.link}
                    placeholder="https://"
                    onChange={(value) =>
                      updateItem("certifications", item.id, { link: value })
                    }
                  />
                </EntryCard>
              ))}
            </div>
          </section>

          <section className="rounded-3xl border border-zinc-800 bg-zinc-900/70 p-6">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-zinc-300">
                Skills (one per line)
              </span>
              <textarea
                rows={5}
                value={skillsText}
                onChange={(event) => setSkillsText(event.target.value)}
                placeholder={"JavaScript\nReact\nNode.js"}
                className="w-full resize-y rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-sm leading-6 outline-none transition placeholder:text-zinc-600 focus:border-zinc-400"
              />
            </label>
          </section>

          <div className="flex justify-end gap-3">
            <Link
              href="/resumes"
              className="rounded-xl border border-zinc-700 px-5 py-3 text-sm font-medium text-zinc-300 transition hover:border-zinc-500 hover:bg-zinc-900"
            >
              Cancel
            </Link>

            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {isSaving ? "Updating..." : "Update resume"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}