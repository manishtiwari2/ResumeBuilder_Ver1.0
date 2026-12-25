<div align="center">
  <img src="https://capsule-render.vercel.app/api?type=waving&color=0:0F172A,50:2563EB,100:06B6D4&height=180&section=header&text=AI%20Resume%20Builder&fontSize=42&fontColor=ffffff&animation=twinkling&fontAlignY=35" width="100%"/>
</div>

# AI Resume Builder (`ResumeBuilder_Ver1.0`)

An open-source, AI-powered resume builder and ATS compatibility analyzer participating in **[Winter of Code Social (WOCS)](https://woc.codesocial.tech/)**.

---

## 🎯 What the Project Does

**AI Resume Builder** is a full-stack web platform that helps users create, analyze, and optimize ATS-friendly resumes from one connected workspace:

- **Interactive Resume Builder (`/builder`):** Create and edit structured resumes (profile, summary, experience, projects, education, skills, certifications) with live preview and AI-powered bullet/summary improvements (`/api/ai/improve`).
- **ATS Resume Analyzer (`/analyzer`):** Upload an existing resume (PDF, DOCX, TXT, or scanned PDF via OCR) and compare it against a target job description using the Google Gemini API (`/api/ai/analyze`) to get an ATS score, matched/missing keywords, strengths, and actionable improvements.
- **Resume & Analysis Management (`/resumes`, `/analyzer/history`):** Save multiple resume drafts, export/download resumes (PDF/DOCX), and revisit or share past ATS reports.
- **Authentication & BYOK Support (`/login`, `/register`):** Sign in seamlessly with **Google OAuth** or email/password via **NextAuth.js**, with optional Bring-Your-Own-Key (BYOK) Gemini API key support (`/api/user/api-key`).

---

## 💡 Why This Project Matters

Most job applications are filtered by **Applicant Tracking Systems (ATS)** before a human recruiter ever reads them. Students, self-taught developers, and early-career job seekers often get rejected not because they lack skills, but because their resumes are poorly structured or missing role-specific keywords.

This project makes ATS feedback, keyword gap analysis, and AI-assisted resume rewriting accessible in a clean, free, open-source workspace—and gives contributors hands-on experience with real-world Next.js App Router, PostgreSQL/Prisma, authentication, document parsing, and LLM integration challenges.

---

## 🛠️ Technologies Used

| Layer | Technologies |
| :--- | :--- |
| **Framework & Language** | Next.js 16 (`16.2.10`, App Router), React 19, TypeScript 5 |
| **Styling & UI** | Tailwind CSS v4 (`@tailwindcss/postcss`), Lucide React, `clsx`, `tailwind-merge`, `react-force-graph` |
| **State & Validation** | Zustand, React Hook Form (`@hookform/resolvers`), Zod |
| **Database & ORM** | PostgreSQL (`pg`), Prisma 7 (`@prisma/client`, `@prisma/adapter-pg`) |
| **Authentication & Email** | NextAuth.js v4 (Google OAuth + Credentials), `bcryptjs`, Nodemailer / Resend |
| **AI Integration** | Google Gemini API (analysis, improvement, and vision OCR fallback) |
| **Document Parsing & Export** | `pdf-parse`, `pdfjs-dist`, `mammoth`, `tesseract.js`, `jspdf`, `html2canvas`, `html-to-image`, `docx`, `pptxgenjs` |
| **Tooling & Deployment** | ESLint 9 (`eslint-config-next`), Vercel |

---

## 📦 How to Install and Run Locally

### Prerequisites
- **Node.js 20+** and **npm**
- A **PostgreSQL** database (local or free-tier cloud such as [Neon](https://neon.tech) or [Supabase](https://supabase.com))
- Free-tier API keys for the features you want to test (Google Gemini, Google OAuth, Resend)

### Local Setup Steps

1. **Fork & clone the repository**

   ```bash
   git clone https://github.com/<your-username>/ResumeBuilder_Ver1.0.git
   cd ResumeBuilder_Ver1.0
   ```

2. **Install dependencies** *(automatically runs `prisma generate` via `postinstall`)*

   ```bash
   npm install
   ```

3. **Create `.env.local`** in the project root *(never commit `.env.local` or secrets)*:

   ```env
   # Database
   DATABASE_URL="postgresql://<user>:<password>@<host>:<port>/<db>?sslmode=require"

   # NextAuth
   NEXTAUTH_URL="http://localhost:3000"
   NEXTAUTH_SECRET="<random-32-byte-base64>"
   AUTH_SECRET="<same-as-NEXTAUTH_SECRET>"
   ADMIN_EMAILS="admin@example.com"

   # Google Gemini (for AI analyzer, improvements, and vision fallback)
   GEMINI_API_KEY="<your-gemini-api-key>"
   GEMINI_MODEL="gemini-3-flash-preview"

   # Google OAuth (optional, for Continue with Google)
   GOOGLE_CLIENT_ID="<your-google-client-id>"
   GOOGLE_CLIENT_SECRET="<your-google-client-secret>"

   # Resend (optional, for OTP emails)
   RESEND_API_KEY="<your-resend-api-key>"
   ```

4. **Apply the Prisma migrations to your database**

   ```bash
   npx prisma migrate deploy
   ```

5. **Start the development server**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) in your browser.

6. **Verify before opening a PR**

   ```bash
   npm run lint
   npx tsc --noEmit
   npm run build
   ```

---

## 🚀 Where Contributors Should Start

New to the codebase? Follow these steps before picking up a task:

1. **Read the project guides first:**
   - [CONTRIBUTING.md](CONTRIBUTING.md) — WOCS workflow, branch naming, code conventions, PR checklist, and AI-assistance policy.
   - [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) — Community standards and reporting guidelines.
   - [SECURITY.md](SECURITY.md) — How to report security vulnerabilities privately.
2. **Explore the codebase structure** below to locate the area you want to work on.
3. **Verify local build & lint** (`npm run lint`, `npm run build`) work on your machine before editing code.

---

## 🐛 Where to Find Available Issues

All open tasks are tracked on **[GitHub Issues](https://github.com/vaibhav-z-coder/ResumeBuilder_Ver1.0/issues)**.

Browse issues using our **WOCS difficulty levels & labels**:
- **Level 1 — 2 points (`good first issue` / `beginner`):** Docs, UI polish, templates, onboarding improvements.
- **Level 2 — 5 points (`intermediate`):** Bug fixes, API improvements, database migrations, unit tests, refactoring.
- **Level 3 — 11 points (`advanced`):** Security hardening, auth/session architecture, rate limiting, major features.

> **How to claim an issue:** Comment on the issue with a short explanation of your approach and wait for a maintainer to assign it to you before opening a PR. See [CONTRIBUTING.md](CONTRIBUTING.md) for full details.

---

## 📂 Project Structure

```text
├─ app/
│   ├─ page.tsx               # Landing page
│   ├─ login/                 # Sign-in page & Forgot Password modal
│   ├─ register/              # Registration page (Google OAuth + Email/Password)
│   ├─ builder/               # Resume builder UI (/builder, /builder/new, /builder/[id])
│   ├─ analyzer/              # ATS analyzer UI, history & visualization components
│   ├─ resumes/               # Saved resumes list & preview/download pages
│   └─ api/                   # Next.js Route Handlers (auth, register, resumes, ai, analyzer, files, user)
├─ src/
│   ├─ auth.ts                # NextAuth configuration (Google + Credentials)
│   └─ lib/                   # Shared Prisma client and helpers
├─ prisma/
│   ├─ schema.prisma          # Database models (User, Resume, ResumeAnalysis, etc.)
│   └─ migrations/            # Prisma migration history
├─ public/                    # Static assets (images, illustrations)
├─ CONTRIBUTING.md            # Contribution & WOCS guidelines
├─ CODE_OF_CONDUCT.md         # Community Code of Conduct
├─ SECURITY.md                # Vulnerability disclosure policy
├─ next.config.ts             # Next.js configuration
├─ tsconfig.json              # TypeScript configuration (strict mode, @/* alias)
└─ package.json               # Dependencies & scripts
```

---

## 🔐 Environment Variables (Vercel Deployment)

| Variable | Description |
| :--- | :--- |
| `DATABASE_URL` | PostgreSQL connection string |
| `NEXTAUTH_URL` | Base URL of the deployed site (e.g., `https://resume-builder-ver1-0-5yat.vercel.app`) |
| `NEXTAUTH_SECRET` | Random secret used by NextAuth for signing JWTs |
| `AUTH_SECRET` | Same value as `NEXTAUTH_SECRET` |
| `ADMIN_EMAILS` | Comma-separated exact email addresses with admin access |
| `GEMINI_API_KEY` | Google Gemini API key for AI analysis & improvements |
| `GEMINI_MODEL` | Gemini model name (e.g., `gemini-3-flash-preview`) |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `RESEND_API_KEY` | Resend API key for password-reset OTP emails |

---

## 🙋‍♂️ Maintainer

**Vaibhav Singh** — Project Admin  
GitHub: [@vaibhav-z-coder](https://github.com/vaibhav-z-coder)
