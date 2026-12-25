import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import { compare } from "bcryptjs";
import { z } from "zod";

import { prisma } from "@/lib/prisma";

const credentialsSchema = z.object({
  email: z
    .string()
    .trim()
    .email()
    .transform((value) => value.toLowerCase()),
  password: z.string().min(1),
});



const authSecret = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET;

if (!authSecret && process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build") {
  throw new Error("NEXTAUTH_SECRET or AUTH_SECRET must be set in production.");
}

export const authOptions: NextAuthOptions = {
  secret: authSecret,
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  providers: [
    GoogleProvider({
      clientId: (process.env.GOOGLE_CLIENT_ID || "missing_google_client_id").trim(),
      clientSecret: (process.env.GOOGLE_CLIENT_SECRET || "missing_google_client_secret").trim(),
      allowDangerousEmailAccountLinking: true,
    }),
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: {
          label: "Email",
          type: "email",
        },
        password: {
          label: "Password",
          type: "password",
        },
      },
      async authorize(credentials) {
        const parsedCredentials = credentialsSchema.safeParse(credentials);

        if (!parsedCredentials.success) {
          return null;
        }

        const { email, password } = parsedCredentials.data;

        const userRows = await prisma.$queryRaw<Array<{ id: string; name: string; email: string; password: string | null }>>`
          SELECT "id", "name", "email", "password"
          FROM "User"
          WHERE TRIM(LOWER("email")) = TRIM(LOWER(${email}))
          LIMIT 1
        `;
        const user = userRows[0] ?? null;

        if (!user?.password) {
          return null;
        }

        const cleanPassword = password.trim();
        const passwordMatches = await compare(cleanPassword, user.password);

        if (!passwordMatches) {
          return null;
        }

        return {
          id: user.id,
          name: user.name,
          email: user.email,
        };
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider === "google" && user.email) {
        const cleanEmail = user.email.toLowerCase().trim();
        const existingRows = await prisma.$queryRaw<Array<{ id: string }>>` 
          SELECT "id" FROM "User" WHERE TRIM(LOWER("email")) = TRIM(LOWER(${cleanEmail})) LIMIT 1
        `;
        const existingUser = existingRows[0] ?? null;

        if (!existingUser) {
          const created = await prisma.user.create({
            data: {
              email: cleanEmail,
              name: user.name || user.email.split("@")[0],
              image: user.image,
              emailVerified: new Date(),
            },
          });
          user.id = created.id;
        } else {
          user.id = existingUser.id;
        }
      }
      return true;
    },
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.email = user.email;
      }

      const currentUser = await prisma.user.findUnique({
        where: { id: token.id as string },
        select: { tokenVersion: true },
      });

      if (user) {
        token.tokenVersion = currentUser?.tokenVersion;
      }

      // Tokens made before tokenVersion existed count as version 0.
      if (!currentUser || (token.tokenVersion ?? 0) !== currentUser.tokenVersion) {
        // NextAuth treats an error here as "no session" and clears the cookie.
        throw new Error("Session is no longer valid.");
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as { id?: string }).id = token.id as string;
        if (token.email) {
          session.user.email = token.email as string;
        }
      }
      return session;
    },
  },
};