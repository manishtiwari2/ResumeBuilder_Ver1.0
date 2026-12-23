# Contributing to AI Resume Builder

Thank you for contributing to **AI Resume Builder** (`ResumeBuilder_Ver1.0`)! We welcome first-time and experienced open-source contributors alike.

---

## 1. Welcome & WOCS Context

This project participates in **[Winter of Code Social (WOCS)](https://woc.codesocial.tech/)**:

- **Coding period:** November 1, 2026 – January 31, 2027
- **Scoring:** Only **merged PRs** reviewed by a human maintainer earn points.
- **Difficulty labels:**
  - `beginner` (docs, typos, `good first issue`) = **2 pts**
  - `intermediate` (bug fixes, tests, small features) = **5 pts**
  - `advanced` (major features, refactors, architecture) = **11 pts**
- **Code of Conduct:** All participants follow the [WOCS Code of Conduct](https://woc.codesocial.tech/code-of-conduct).
- **Spam / conduct reports:** Email [codesocialcommunity@gmail.com](mailto:codesocialcommunity@gmail.com).

---

## 2. Ways to Contribute

- **Code:** Fix bugs in API routes (`app/api/`), Zustand stores, React Hook Form flows, or UI components; improve TypeScript safety; or refactor architecture.
- **Docs:** Improve [README.md](README.md), document environment variables and API routes, and keep code comments accurate.
- **Design / UI / Accessibility:** Improve responsive layouts across `/builder`, `/analyzer`, and `/resumes`, contrast, keyboard navigation, and `aria-*` attributes.
- **Tests:** Help set up a test runner and write unit or integration tests for resume parsing, ATS analysis, and API routes.
- **Bug reports:** Open clear, reproducible issues with steps to reproduce, expected vs. actual behavior, and screenshots/logs.

---

## 3. Before You Start

1. Read [README.md](README.md) to understand the project overview, environment variables, and API routes.
2. Set up the project locally using the steps below.
3. Confirm `npm run lint` and `npm run build` pass on your machine before making changes.

> **Tooling note:** There is currently no automated test runner configured in `package.json`. Use `npm run lint` (ESLint via `eslint.config.mjs`), `npx tsc --noEmit` (TypeScript check), and `npm run build` (`prisma generate && next build`) to verify your changes before opening a PR.

---

## 4. Local Setup

Contributors must create and use their own free-tier accounts and keys. **Never ask for or commit production credentials.**

1. **Fork this repository** on GitHub and clone your fork:

   ```bash
   git clone https://github.com/<your-username>/ResumeBuilder_Ver1.0.git
   cd ResumeBuilder_Ver1.0
   ```

2. **Install dependencies** (this also runs `prisma generate` via `postinstall`):

   ```bash
   npm install
   ```

3. **Create `.env.local`** in the project root (do **not** commit it) and fill in your own keys as listed in [README.md](README.md):
   - **Database:** `DATABASE_URL` — your local or free-tier PostgreSQL connection string.
   - **NextAuth:** `NEXTAUTH_URL="http://localhost:3000"`, `NEXTAUTH_SECRET`, and `AUTH_SECRET` (random 32-byte base64 strings).
   - **Google Gemini (AI features):** `GEMINI_API_KEY` (free API key from [Google AI Studio](https://aistudio.google.com/)) and `GEMINI_MODEL` (e.g., `gemini-3-flash-preview`).
   - **Google OAuth:** `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
   - **Email / OTP:** `RESEND_API_KEY` (or your local SMTP credentials for Nodemailer, depending on the flow you are testing).

4. **Run Prisma migrations** to set up your database tables:

   ```bash
   npx prisma migrate dev --name init
   ```

5. **Start the development server:**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) in your browser.

6. **Never commit `.env.local` or any secrets.** Check `git status` and `git diff` before pushing.

---

## 5. Finding & Claiming an Issue

- Browse open issues labeled `wocs`, `good first issue`, `beginner`, `intermediate`, or `advanced`.
- Issues are open to all participants — no reserving issues for specific people.
- **How to request assignment:** Comment on the issue with a short explanation of how you plan to approach it, and wait for a maintainer to assign you before starting work.
- Limit yourself to **1–2 assigned issues** at a time.
- If you can no longer finish an issue, please comment promptly so a maintainer can unassign and reopen it for others.
- Assignments may be reassigned after about **7 days of inactivity** without an update.

---

## 6. Git Workflow

Never work directly on `main`. Always use a dedicated branch per issue.

```bash
# Add upstream remote (once)
git remote add upstream https://github.com/vaibhav-z-coder/ResumeBuilder_Ver1.0.git

# Sync your local main branch
git checkout main
git pull upstream main

# Create a branch named after the issue type and number
git checkout -b fix/123-ats-score-parsing
```

- **Branch naming:** `feat/<issue>-short-desc`, `fix/<issue>-short-desc`, `docs/<issue>-short-desc`, `refactor/<issue>-short-desc`.
- **Commits:** Keep commits small and focused using Conventional Commits style:
  - `feat: add PDF export preview in resume builder`
  - `fix: handle empty job description in analyzer route`
  - `docs: update local PostgreSQL setup steps in README.md`
- **Push and open a PR:**

  ```bash
  git push origin fix/123-ats-score-parsing
  ```

  Then open a pull request against `main` on GitHub.

---

## 7. Code Style & Conventions

Derived from the repository's existing configuration ([tsconfig.json](tsconfig.json), [eslint.config.mjs](eslint.config.mjs), [postcss.config.mjs](postcss.config.mjs), and [prisma/schema.prisma](prisma/schema.prisma)):

- **TypeScript:** `strict: true` is enabled in `tsconfig.json`. Prefer explicit types and validate API inputs with `zod`.
- **Imports:** Use the `@/*` path alias (mapped to `./src/*`, `./app/*`, and `./*` in `tsconfig.json`).
- **Styling & UI:** Use Tailwind CSS v4 (`@tailwindcss/postcss`, `app/globals.css`), `lucide-react` icons, and `clsx` / `tailwind-merge` for class utilities.
- **State & Forms:** Use `zustand` for client-side state and `react-hook-form` with `@hookform/resolvers` and `zod` for form handling.
- **Database:** Use the Prisma client (`src/lib/prisma.ts`, generated to `src/generated/prisma`). Keep `prisma/schema.prisma` changes accompanied by clean migrations.
- **Formatting & lint:** Run `npm run lint` and match the surrounding file style (quotes, spacing, imports). Do not make unrelated formatting edits across untouched files.

---

## 8. Pull Request Checklist

Before requesting review, verify that your PR includes:

- [ ] Linked issue (`Closes #123`)
- [ ] Clear description of what changed, why, and how you tested it
- [ ] Screenshots or screen recordings for any UI change (before & after when helpful)
- [ ] `npm run lint` and `npm run build` pass locally
- [ ] No unrelated changes or stray files
- [ ] Documentation updated if behavior or env vars changed
- [ ] No secrets, API keys, `.env.local`, or real personal resume data
- [ ] AI assistance disclosed (yes/no and how) — and you can explain every line you submit

---

## 9. Review Process

- A human maintainer reviews every PR. There is no auto-merge on scored WOCS PRs.
- Maintainers aim to respond within a few business days. Please do not ping repeatedly.
- If changes are requested, push follow-up commits to the same branch and reply to review comments.
- If your PR has merge conflicts, sync with `upstream/main` and resolve them locally before pushing.

---

## 10. AI-Assisted Contribution Policy

Per WOCS rules:

- AI coding tools are allowed, provided you understand, test, and can explain every line of your change.
- Mention any significant AI assistance in your PR description.
- Bulk, auto-generated, copy-pasted, or low-effort PRs (e.g., unverified AI rewrites or spammy doc churn) will be closed without review.

---

## 11. Project-Specific Security & Privacy Rules

Because AI Resume Builder handles user accounts, resumes, and AI API calls:

- **No real user PII or resumes:** Never commit real resumes, personal phone numbers, email addresses, or documents in test fixtures, examples, or screenshots. Use obviously fake sample data only.
- **Security impact for auth & DB changes:** Changes to `src/auth.ts`, `app/api/auth/*`, `app/api/user/*`, or `prisma/schema.prisma` must clearly explain their security and authorization impact in the PR description.
- **AI & file-upload safety:** Changes to `app/api/ai/*`, `app/api/analyzer/*`, or `app/api/files/extract/*` must preserve input size limits, `zod` validation, and safe error handling.
- **Private security reporting:** Report security vulnerabilities privately to the repository maintainers or via GitHub Security Advisories — never in public issues or PRs.

---

## 12. Communication

- **GitHub Issues & PRs:** Use GitHub for task discussion, assignment requests, implementation questions, and code review.
- **WOCS Discord:** Use the [WOCS Discord](https://discord.gg/MSTNyRSPYW) for general questions, introductions, and community help.

---

## 13. Recognition

All merged, human-reviewed PRs count toward the [Winter of Code Social leaderboard](https://woc.codesocial.tech/) and participant certificates/recognition as outlined on the WOCS portal.
