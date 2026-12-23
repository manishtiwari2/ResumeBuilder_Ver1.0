# Security Policy

## Reporting a Vulnerability

Please **do not** report security vulnerabilities in public GitHub issues, pull requests, or Discord channels.

To report a vulnerability privately:

- **Use GitHub Private Vulnerability Reporting:** Go to the repository's **Security** tab and click **Report a vulnerability**.
- **Or contact the maintainer directly:** Reach out privately to `@vaibhav-z-coder` via GitHub.

### What to Include

- A clear description of the issue and its potential impact
- Steps to reproduce (using dummy/fake data only)
- Affected file paths or routes (e.g., `src/auth.ts`, `prisma/schema.prisma`, `app/api/...`)
- Any suggested fix, if you have one

> **Important:** Never include real user data, personal resume information (PII), or live API keys in a vulnerability report.

---

## In Scope

We especially welcome reports involving:

- **Authentication & route protection:** NextAuth.js integration (`src/auth.ts`), OTP/password-reset flows (`app/api/auth/*`, `app/api/register/phone/route.ts`), or unauthorized access to protected routes/APIs (`app/api/resumes/*`, `app/api/analyses/*`, `app/api/user/api-key/route.ts`).
- **Database security & authorization:** Prisma queries or data-access logic (`prisma/schema.prisma`, `src/lib/prisma.ts`, API routes) allowing cross-user data access.
- **Secret / API key exposure:** Keys accidentally committed to git, hardcoded in docs/code, or exposed via `NEXT_PUBLIC_*` variables, client bundles, or API responses.
- **AI & file-parsing safety:** Prompt injection, input validation bypasses, or unsafe file-processing bugs in `app/api/ai/*`, `app/api/analyzer/*`, or `app/api/files/extract/route.ts`.

---

## Out of Scope

- Automated scanners generating noise without a concrete proof of concept
- Denial-of-service testing against deployed third-party infrastructure (Vercel, PostgreSQL hosting, Google Gemini API, Resend)
- Issues requiring physical access to a user's device

---

## Response Expectations

We aim to acknowledge private reports within a few days and keep you updated as we investigate and fix the issue. Please give us reasonable time to patch the issue before disclosing it publicly.
