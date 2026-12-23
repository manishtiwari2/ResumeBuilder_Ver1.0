"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getSession, signOut } from "next-auth/react";
import {
  ArrowRight,
  BriefcaseBusiness,
  CheckCircle2,
  FileSearch,
  FileText,
  History,
  LogIn,
  LogOut,
  PenLine,
  Sparkles,
  UserRound,
} from "lucide-react";

const primaryActions = [
  {
    title: "Build a new resume",
    description:
      "Create a structured, ATS-friendly resume with live preview and AI improvements.",
    icon: PenLine,
    accent: "text-violet-300",
    surface: "border-violet-400/15 bg-violet-400/[0.06]",
  },
  {
    title: "Analyze a resume",
    description:
      "Compare a resume with a job description and generate a detailed ATS report.",
    icon: FileSearch,
    accent: "text-sky-300",
    surface: "border-sky-400/15 bg-sky-400/[0.06]",
  },
  {
    title: "My resumes",
    description:
      "Open, edit, preview, download, or delete resumes saved to your account.",
    icon: FileText,
    accent: "text-emerald-300",
    surface: "border-emerald-400/15 bg-emerald-400/[0.06]",
  },
  {
    title: "Analysis history",
    description:
      "Review saved ATS reports, open full details, share reports, or remove old records.",
    icon: History,
    accent: "text-amber-300",
    surface: "border-amber-400/15 bg-amber-400/[0.06]",
  },
];

export default function Home() {
  const [sessionUser, setSessionUser] = useState<{
    name?: string | null;
    email?: string | null;
  } | null>(null);
  const [isSessionLoading, setIsSessionLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const loadSession = async () => {
      try {
        const session = await getSession();

        if (isMounted) {
          setSessionUser(session?.user ?? null);
        }
      } finally {
        if (isMounted) {
          setIsSessionLoading(false);
        }
      }
    };

    void loadSession();

    return () => {
      isMounted = false;
    };
  }, []);

  const greetingName =
    sessionUser?.name?.trim().split(/\s+/)[0] ||
    sessionUser?.email?.split("@")[0]?.trim() ||
    "Builder";

  const isLoggedIn = Boolean(sessionUser);

  return (
    <main className="min-h-screen bg-[#070708] text-white">
      <div className="hero-backdrop pointer-events-none fixed inset-0 overflow-hidden opacity-55 [mask-image:radial-gradient(circle_at_center,black,transparent_88%)]">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(124,58,237,0.12),transparent_34%),radial-gradient(circle_at_85%_78%,rgba(14,165,233,0.08),transparent_28%)]" />

        <div className="absolute inset-0 opacity-[0.14] [background-image:linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] [background-size:64px_64px] [mask-image:linear-gradient(to_bottom,black,transparent_90%)]" />

        <div className="absolute left-[1.5%] top-[19%] hidden opacity-45 blur-[0.2px] 2xl:block">
          <div className="relative h-[420px] w-[310px] animate-[resumeDrift_12s_ease-in-out_infinite] rounded-[30px] border border-white/[0.1] bg-[linear-gradient(160deg,rgba(255,255,255,0.085),rgba(255,255,255,0.025))] p-3 shadow-[0_34px_110px_rgba(0,0,0,0.48)] backdrop-blur-2xl">
            <div className="h-full rounded-[24px] border border-white/[0.08] bg-[#111116]/95 p-5">
              <div className="flex items-center gap-3 border-b border-white/[0.07] pb-4">
                <div className="h-12 w-12 rounded-full border border-violet-400/20 bg-[radial-gradient(circle_at_35%_30%,rgba(196,181,253,0.9),rgba(91,33,182,0.35)_55%,rgba(24,24,27,1)_56%)]" />

                <div className="flex-1">
                  <div className="h-2.5 w-28 rounded-full bg-white/70" />
                  <div className="mt-2 h-2 w-20 rounded-full bg-white/15" />
                </div>
              </div>

              <div className="mt-5 space-y-5">
                <div>
                  <div className="flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[0.2em] text-violet-300/80">
                    <span className="h-1.5 w-1.5 rounded-full bg-violet-300" />
                    Profile
                  </div>

                  <div className="mt-3 space-y-2">
                    <div className="h-1.5 rounded-full bg-white/15" />
                    <div className="h-1.5 w-[92%] rounded-full bg-white/10" />
                    <div className="h-1.5 w-[78%] rounded-full bg-white/[0.07]" />
                  </div>
                </div>

                <div>
                  <div className="flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[0.2em] text-sky-300/80">
                    <span className="h-1.5 w-1.5 rounded-full bg-sky-300" />
                    Experience
                  </div>

                  <div className="mt-3 space-y-3">
                    {["w-[88%]", "w-[96%]", "w-[72%]"].map((width) => (
                      <div
                        key={width}
                        className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3"
                      >
                        <div
                          className={`h-2 ${width} rounded-full bg-white/18`}
                        />
                        <div className="mt-2 h-1.5 w-[70%] rounded-full bg-white/[0.07]" />
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[0.2em] text-emerald-300/80">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                    Skills
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {["React", "TypeScript", "Node", "SQL"].map((skill) => (
                      <span
                        key={skill}
                        className="rounded-full border border-white/[0.07] bg-white/[0.035] px-2.5 py-1 text-[9px] text-white/55"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="absolute -right-10 top-10 rounded-2xl border border-emerald-400/15 bg-[#11161A]/90 px-4 py-3 shadow-[0_18px_50px_rgba(0,0,0,0.42)] backdrop-blur-xl">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-300" />

                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-emerald-300/75">
                    ATS Score
                  </p>

                  <p className="mt-0.5 text-xl font-semibold text-white">
                    86 / 100
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="absolute right-[1.5%] top-[24%] hidden opacity-40 blur-[0.2px] 2xl:block">
          <div className="animate-[resumeDriftReverse_14s_ease-in-out_infinite] rounded-[28px] border border-white/[0.09] bg-white/[0.035] p-4 shadow-[0_30px_90px_rgba(0,0,0,0.44)] backdrop-blur-2xl">
            <div className="w-[280px] rounded-[22px] border border-white/[0.07] bg-[#0E0E13]/95 p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-amber-400/15 bg-amber-400/[0.07]">
                    <BriefcaseBusiness className="h-5 w-5 text-amber-300" />
                  </span>

                  <div>
                    <p className="text-xs font-semibold text-white">
                      Frontend Developer
                    </p>

                    <p className="mt-1 text-[10px] text-zinc-500">
                      Target role
                    </p>
                  </div>
                </div>

                <span className="rounded-full border border-emerald-400/15 bg-emerald-400/[0.07] px-2 py-1 text-[9px] font-semibold text-emerald-300">
                  Strong match
                </span>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2">
                {["Keywords", "Impact", "Clarity"].map((label, index) => (
                  <div
                    key={label}
                    className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3 text-center"
                  >
                    <p className="text-lg font-semibold text-white">
                      {[91, 82, 88][index]}
                    </p>

                    <p className="mt-1 text-[9px] text-zinc-500">{label}</p>
                  </div>
                ))}
              </div>

              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between text-[10px] text-zinc-500">
                  <span>Profile strength</span>
                  <span>86%</span>
                </div>

                <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
                  <div className="h-full w-[86%] rounded-full bg-[linear-gradient(90deg,#7C3AED,#38BDF8,#34D399)] shadow-[0_0_20px_rgba(56,189,248,0.35)]" />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="absolute bottom-[12%] left-[13%] hidden animate-[resumeOrbit_16s_linear_infinite] items-center gap-3 rounded-2xl border border-sky-400/10 bg-sky-400/[0.025] px-4 py-3 opacity-45 backdrop-blur-xl 2xl:flex">
          <UserRound className="h-4 w-4 text-sky-300" />
          <span className="text-[11px] font-medium text-sky-100/80">
            Profile optimized
          </span>
        </div>

        <div className="absolute bottom-[10%] right-[14%] hidden animate-[resumeOrbitReverse_18s_linear_infinite] items-center gap-3 rounded-2xl border border-violet-400/10 bg-violet-400/[0.025] px-4 py-3 opacity-40 backdrop-blur-xl 2xl:flex">
          <Sparkles className="h-4 w-4 text-violet-300" />
          <span className="text-[11px] font-medium text-violet-100/80">
            AI suggestions ready
          </span>
        </div>

        <div className="absolute left-[30%] top-[14%] h-2 w-2 animate-[resumePulse_4s_ease-in-out_infinite] rounded-full bg-violet-300/35 shadow-[0_0_18px_rgba(196,181,253,0.38)]" />

        <div className="absolute right-[30%] top-[36%] h-1.5 w-1.5 animate-[resumePulse_5s_ease-in-out_infinite_1s] rounded-full bg-sky-300/30 shadow-[0_0_16px_rgba(125,211,252,0.34)]" />

        <div className="absolute bottom-[28%] left-[44%] h-1.5 w-1.5 animate-[resumePulse_6s_ease-in-out_infinite_2s] rounded-full bg-emerald-300/30 shadow-[0_0_16px_rgba(110,231,183,0.3)]" />
      </div>

      <div className="relative z-10 mx-auto min-h-screen max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
        <header className="hero-header grid grid-cols-[1fr_auto] items-center gap-4 border-b border-white/[0.08] pb-5 md:grid-cols-[1fr_auto_1fr]">
          <Link href="/" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-violet-400/20 bg-violet-400/[0.08]">
              <Sparkles className="h-5 w-5 text-violet-300" />
            </span>

            <div>
              <p className="text-sm font-semibold tracking-tight text-white">
                ResumeAgent
              </p>

              <p className="text-xs text-zinc-500">AI Resume Workspace</p>
            </div>
          </Link>

          <div className="order-3 col-span-2 flex justify-center md:order-none md:col-span-1">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-400/15 bg-violet-400/[0.06] px-4 py-2 text-sm font-medium text-zinc-300 shadow-[0_10px_30px_rgba(0,0,0,0.2)]">
              <span
                className={`h-2 w-2 rounded-full ${
                  isLoggedIn
                    ? "bg-emerald-300 shadow-[0_0_14px_rgba(110,231,183,0.55)]"
                    : "bg-zinc-500"
                }`}
              />

              <span>
                Hi,{" "}
                <span className="font-semibold text-white">
                  {isSessionLoading ? "Builder" : greetingName}
                </span>
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            {!isLoggedIn && (
              <Link
                href="/login"
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-black transition hover:bg-zinc-200"
              >
                <LogIn className="h-4 w-4" />
                Sign in
              </Link>
            )}

            {isLoggedIn && (
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: "/" })}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-red-400/15 bg-red-400/[0.05] px-3.5 text-sm font-medium text-red-200 transition hover:border-red-400/30 hover:bg-red-400/[0.1] hover:text-white"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            )}
          </div>
        </header>

        <section className="grid gap-12 py-16 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:py-24">
          <div>
            <div
              style={{ animationDelay: "90ms" }}
              className="hero-reveal inline-flex items-center gap-2 rounded-full border border-violet-400/15 bg-violet-400/[0.06] px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-violet-200"
            >
              <Sparkles className="h-3.5 w-3.5" />
              AI Resume Builder & Analyzer
            </div>

            <h1
              style={{ animationDelay: "180ms" }}
              className="hero-reveal mt-6 max-w-4xl text-4xl font-semibold tracking-[-0.035em] text-white sm:text-5xl lg:text-6xl"
            >
              Build stronger resumes and improve ATS compatibility.
            </h1>

            <p
              style={{ animationDelay: "270ms" }}
              className="hero-reveal mt-6 max-w-2xl text-base leading-8 text-zinc-400 sm:text-lg"
            >
              Create professional resumes, analyze existing documents, compare
              them with job descriptions, and improve content using AI—all from
              one connected workspace.
            </p>

            <div
              style={{ animationDelay: "360ms" }}
              className="hero-reveal mt-8 flex flex-col gap-3 sm:flex-row"
            >
              <Link
                href="/builder"
                className="group relative inline-flex min-h-14 items-center justify-center gap-3 overflow-hidden rounded-[18px] bg-white px-7 py-3.5 text-base font-semibold text-black shadow-[0_16px_40px_rgba(255,255,255,0.08)] transition duration-200 hover:-translate-y-1 hover:bg-zinc-200 hover:shadow-[0_20px_50px_rgba(255,255,255,0.12)] active:translate-y-0"
              >
                <span className="hero-cta-sheen pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.65),transparent)]" />
                Build New Resume

                <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1" />
              </Link>

              <Link
                href="/analyzer"
                className="group inline-flex min-h-14 items-center justify-center gap-3 rounded-[18px] border border-white/[0.1] bg-white/[0.04] px-7 py-3.5 text-base font-semibold text-zinc-100 shadow-[0_16px_40px_rgba(0,0,0,0.2)] transition duration-200 hover:-translate-y-1 hover:border-violet-400/30 hover:bg-violet-400/[0.09] hover:text-white hover:shadow-[0_20px_50px_rgba(76,29,149,0.16)] active:translate-y-0"
              >
                Analyze Existing Resume

                <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1" />
              </Link>
            </div>
          </div>

          <div
            style={{ animationDelay: "220ms" }}
            className="hero-panel rounded-[30px] border border-white/[0.08] bg-white/[0.025] p-3 shadow-[0_30px_90px_rgba(0,0,0,0.35)]"
          >
            <div className="rounded-[24px] border border-white/[0.07] bg-[#0D0D10] p-5 sm:p-6">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-zinc-500">
                Workspace navigation
              </p>

              <div className="mt-5 grid gap-3">
                {primaryActions.map((action, index) => {
                  const Icon = action.icon;

                  return (
                    <article
                      key={action.title}
                      style={{ animationDelay: `${320 + index * 95}ms` }}
                      className="workspace-card group relative overflow-hidden rounded-[22px] border border-white/[0.08] bg-[linear-gradient(145deg,rgba(28,28,33,0.95),rgba(14,14,18,0.98))] p-4 shadow-[0_18px_45px_rgba(0,0,0,0.28)] transition duration-300 hover:-translate-y-1 hover:border-white/[0.16] hover:shadow-[0_24px_60px_rgba(0,0,0,0.38)]"
                    >
                      <div className="absolute inset-0 opacity-0 transition duration-500 group-hover:opacity-100">
                        <div className="absolute -right-10 -top-12 h-28 w-28 rounded-full bg-violet-400/[0.08] blur-3xl" />
                        <div className="absolute -bottom-12 left-1/3 h-24 w-24 rounded-full bg-sky-400/[0.06] blur-3xl" />
                      </div>

                      <div className="relative flex items-center gap-4">
                        <span
                          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition duration-300 group-hover:scale-105 ${action.surface}`}
                        >
                          <Icon className={`h-5 w-5 ${action.accent}`} />
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold tracking-tight text-white sm:text-base">
                            {action.title}
                          </span>

                          <span className="mt-1.5 block text-xs leading-5 text-zinc-500 transition duration-300 group-hover:text-zinc-400">
                            {action.description}
                          </span>
                        </span>

                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/[0.07] bg-white/[0.025] text-[10px] font-semibold text-zinc-600 transition duration-300 group-hover:border-white/[0.13] group-hover:bg-white/[0.05] group-hover:text-zinc-400">
                          0{index + 1}
                        </span>
                      </div>

                      <div className="relative mt-4 h-px overflow-hidden bg-white/[0.05]">
                        <div
                          style={{ animationDelay: `${index * 450}ms` }}
                          className="workspace-card-line h-full w-1/3 bg-[linear-gradient(90deg,transparent,rgba(167,139,250,0.75),rgba(56,189,248,0.65),transparent)]"
                        />
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </div>

      <style>{`
        @keyframes resumeDrift {
          0%, 100% {
            transform: translate3d(0, 0, 0) rotate(-1.5deg);
          }

          50% {
            transform: translate3d(14px, -18px, 0) rotate(1deg);
          }
        }

        @keyframes resumeDriftReverse {
          0%, 100% {
            transform: translate3d(0, 0, 0) rotate(1deg);
          }

          50% {
            transform: translate3d(-16px, 16px, 0) rotate(-1deg);
          }
        }

        @keyframes resumeOrbit {
          0%, 100% {
            transform: translate3d(0, 0, 0);
          }

          25% {
            transform: translate3d(12px, -8px, 0);
          }

          50% {
            transform: translate3d(22px, 0, 0);
          }

          75% {
            transform: translate3d(10px, 10px, 0);
          }
        }

        @keyframes resumeOrbitReverse {
          0%, 100% {
            transform: translate3d(0, 0, 0);
          }

          25% {
            transform: translate3d(-12px, 8px, 0);
          }

          50% {
            transform: translate3d(-22px, 0, 0);
          }

          75% {
            transform: translate3d(-10px, -10px, 0);
          }
        }

        @keyframes resumePulse {
          0%, 100% {
            opacity: 0.25;
            transform: scale(0.8);
          }

          50% {
            opacity: 1;
            transform: scale(1.35);
          }
        }

        @keyframes heroBackdropIn {
          from {
            opacity: 0;
            transform: scale(1.03);
          }

          to {
            opacity: 0.55;
            transform: scale(1);
          }
        }

        @keyframes heroHeaderIn {
          from {
            opacity: 0;
            transform: translateY(-14px);
          }

          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes heroRevealIn {
          from {
            opacity: 0;
            transform: translateY(20px);
            filter: blur(5px);
          }

          to {
            opacity: 1;
            transform: translateY(0);
            filter: blur(0);
          }
        }

        @keyframes heroPanelIn {
          from {
            opacity: 0;
            transform: translateY(24px) scale(0.97);
            filter: blur(4px);
          }

          to {
            opacity: 1;
            transform: translateY(0) scale(1);
            filter: blur(0);
          }
        }

        @keyframes heroCtaSheen {
          0% {
            transform: translateX(-140%) skewX(-12deg);
            opacity: 0;
          }

          25% {
            opacity: 1;
          }

          100% {
            transform: translateX(360%) skewX(-12deg);
            opacity: 0;
          }
        }

        @keyframes workspaceCardIn {
          from {
            opacity: 0;
            transform: translateY(16px) scale(0.985);
          }

          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        @keyframes workspaceLineMove {
          0% {
            transform: translateX(-140%);
          }

          100% {
            transform: translateX(360%);
          }
        }

        .hero-backdrop {
          animation: heroBackdropIn 900ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }

        .hero-header {
          animation: heroHeaderIn 560ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }

        .hero-reveal {
          animation: heroRevealIn 680ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }

        .hero-panel {
          animation: heroPanelIn 720ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }

        .hero-cta-sheen {
          animation: heroCtaSheen 1.4s cubic-bezier(0.22, 1, 0.36, 1) 700ms 1
            both;
        }

        .workspace-card {
          animation: workspaceCardIn 520ms cubic-bezier(0.22, 1, 0.36, 1)
            both;
        }

        .workspace-card-line {
          animation: workspaceLineMove 3.6s ease-in-out infinite;
        }

        @media (prefers-reduced-motion: reduce) {
          [class*="animate-[resumeDrift"],
          [class*="animate-[resumeOrbit"],
          [class*="animate-[resumePulse"],
          .hero-backdrop,
          .hero-header,
          .hero-reveal,
          .hero-panel,
          .hero-cta-sheen,
          .workspace-card,
          .workspace-card-line {
            animation: none !important;
            opacity: 1 !important;
            transform: none !important;
            filter: none !important;
          }
        }
      `}</style>
    </main>
  );
}