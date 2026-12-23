"use client";

import Link from "next/link";
import { signIn } from "next-auth/react";
import { useState } from "react";
import { Loader2, Eye, EyeOff, CheckCircle2 } from "lucide-react";

type RegisterErrors = {
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  form?: string;
};

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [alreadyExists, setAlreadyExists] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const clearError = (field: keyof RegisterErrors) => {
    setErrors((current) => ({
      ...current,
      [field]: undefined,
      form: undefined,
    }));
    setAlreadyExists(false);
  };

  const validateForm = () => {
    const nextErrors: RegisterErrors = {};

    if (!name.trim() || name.trim().length < 2) {
      nextErrors.name = "Full name must be at least 2 characters.";
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      nextErrors.email = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = "Enter a valid email address.";
    }

    if (password.length < 8) {
      nextErrors.password = "Password must contain at least 8 characters.";
    }

    if (password !== confirmPassword) {
      nextErrors.confirmPassword = "Passwords do not match.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleGoogleSignIn = async () => {
    setIsGoogleSubmitting(true);
    setErrors({});
    setAlreadyExists(false);

    try {
      const res = await signIn("google", { callbackUrl: "/", redirect: false });
      if (res?.error) {
        if (
          res.error === "Configuration" ||
          res.error === "OAuthSignin" ||
          res.error.includes("Client")
        ) {
          setErrors({
            form: "Google Sign-In is missing credentials. Please add GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET to your .env file.",
          });
        } else {
          setErrors({ form: `Google sign-in error: ${res.error}` });
        }
        setIsGoogleSubmitting(false);
      } else if (res?.url) {
        window.location.href = res.url;
      } else {
        await signIn("google", { callbackUrl: "/" });
      }
    } catch (error) {
      console.error("Google sign in error:", error);
      setErrors({
        form: "Unable to connect to Google Sign-In right now. Please try again.",
      });
      setIsGoogleSubmitting(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!validateForm()) {
      return;
    }

    setIsSubmitting(true);
    setErrors({});
    setAlreadyExists(false);

    try {
      const cleanEmail = email.trim().toLowerCase();
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: cleanEmail,
          password: password.trim(),
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        if (data.alreadyExists) {
          setAlreadyExists(true);
        }
        setErrors({
          form: data.message || "Unable to create account.",
        });
        return;
      }

      setIsSuccess(true);

      // Automatically sign in the newly created user for seamless access
      const signInRes = await signIn("credentials", {
        email: cleanEmail,
        password: password.trim(),
        redirect: false,
      });

      if (signInRes?.ok) {
        window.location.href = "/";
      } else {
        window.location.href = `/login?email=${encodeURIComponent(cleanEmail)}`;
      }
    } catch (error) {
      console.error("Registration failed:", error);
      setErrors({
        form: "Network error while creating your account. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-zinc-950 px-5 py-10 text-white">
      <div className="mx-auto grid min-h-[calc(100vh-80px)] max-w-6xl items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="hidden lg:block">
          <p className="text-sm font-medium uppercase tracking-[0.24em] text-zinc-500">
            Resume Intelligence Platform
          </p>
          <h1 className="mt-5 max-w-2xl text-5xl font-semibold leading-tight tracking-tight">
            Create your account in seconds and start building ATS-ready resumes.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-zinc-400">
            Sign up with Google in one click or use your email and password — no phone
            number required.
          </p>

          <div className="mt-10 grid max-w-xl gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
              <p className="text-sm font-semibold text-white">Instant OAuth</p>
              <p className="mt-2 text-sm leading-6 text-zinc-500">
                Use your Google account to create or access your profile anytime.
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
              <p className="text-sm font-semibold text-white">Saved drafts</p>
              <p className="mt-2 text-sm leading-6 text-zinc-500">
                Keep your resumes, ATS scores, and AI improvements in one place.
              </p>
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-md rounded-3xl border border-zinc-800 bg-zinc-900/80 p-6 shadow-2xl shadow-black/20 sm:p-8">
          {isSuccess ? (
            <div className="py-10 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <h2 className="mt-5 text-2xl font-semibold">Account created!</h2>
              <p className="mt-2 text-sm text-zinc-400">
                Signing you in and taking you to your workspace...
              </p>
            </div>
          ) : (
            <>
              <div>
                <p className="text-sm uppercase tracking-[0.22em] text-zinc-500">
                  Get started
                </p>
                <h2 className="mt-3 text-3xl font-semibold tracking-tight">
                  Create your account
                </h2>
                <p className="mt-3 text-sm leading-6 text-zinc-400">
                  Continue with Google or sign up with your email — no phone number needed.
                </p>
              </div>

              <div className="mt-8 space-y-4">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={isGoogleSubmitting}
                  className="inline-flex w-full items-center justify-center gap-3 rounded-xl border border-zinc-700 bg-zinc-950 px-5 py-3 font-medium text-white transition hover:border-zinc-500 hover:bg-zinc-900 disabled:opacity-60"
                >
                  {isGoogleSubmitting ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <svg className="h-5 w-5" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                  )}
                  <span>Continue with Google</span>
                </button>

                <div className="flex items-center gap-3 text-[11px] uppercase tracking-[0.2em] text-zinc-600">
                  <span className="h-px flex-1 bg-zinc-800" />
                  or with email
                  <span className="h-px flex-1 bg-zinc-800" />
                </div>
              </div>

              <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
                {errors.form && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm leading-6 text-red-300"
                  >
                    <p>{errors.form}</p>
                    {alreadyExists && (
                      <Link
                        href={`/login?email=${encodeURIComponent(email.trim().toLowerCase())}`}
                        className="mt-1 inline-block font-semibold text-sky-400 underline underline-offset-4 hover:text-sky-300"
                      >
                        Go to Sign In →
                      </Link>
                    )}
                  </div>
                )}

                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-zinc-300">
                    Full name
                  </span>
                  <input
                    type="text"
                    value={name}
                    onChange={(event) => {
                      setName(event.target.value);
                      clearError("name");
                    }}
                    autoComplete="name"
                    placeholder="John Doe"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-white outline-none transition placeholder:text-zinc-600 focus:border-zinc-400"
                  />
                  {errors.name && (
                    <p className="mt-2 text-sm text-red-400">{errors.name}</p>
                  )}
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-zinc-300">
                    Email address
                  </span>
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      clearError("email");
                    }}
                    autoComplete="email"
                    placeholder="name@example.com"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 text-white outline-none transition placeholder:text-zinc-600 focus:border-zinc-400"
                  />
                  {errors.email && (
                    <p className="mt-2 text-sm text-red-400">{errors.email}</p>
                  )}
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-zinc-300">
                    Password
                  </span>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        clearError("password");
                      }}
                      autoComplete="new-password"
                      placeholder="At least 8 characters"
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 pr-12 text-white outline-none transition placeholder:text-zinc-600 focus:border-zinc-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((current) => !current)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-900 hover:text-white"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="mt-2 text-sm text-red-400">{errors.password}</p>
                  )}
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-zinc-300">
                    Confirm password
                  </span>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(event) => {
                        setConfirmPassword(event.target.value);
                        clearError("confirmPassword");
                      }}
                      autoComplete="new-password"
                      placeholder="Re-enter your password"
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 pr-12 text-white outline-none transition placeholder:text-zinc-600 focus:border-zinc-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((current) => !current)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-900 hover:text-white"
                      aria-label={
                        showConfirmPassword ? "Hide confirm password" : "Show confirm password"
                      }
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <p className="mt-2 text-sm text-red-400">
                      {errors.confirmPassword}
                    </p>
                  )}
                </label>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 font-semibold text-black transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {isSubmitting ? "Creating account..." : "Create account"}
                </button>
              </form>

              <p className="mt-7 text-center text-sm text-zinc-500">
                Already have an account?{" "}
                <Link
                  href="/login"
                  className="font-medium text-sky-400 underline-offset-4 hover:text-sky-300 hover:underline"
                >
                  Sign in
                </Link>
              </p>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
