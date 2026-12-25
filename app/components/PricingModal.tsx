"use client";

import React, { useEffect, useState } from "react";
import { Check, Sparkles, X, Zap, Crown, ShieldCheck, Key, Eye, EyeOff, Trash2, ExternalLink } from "lucide-react";

type PricingModalProps = {
  isOpen: boolean;
  onClose: () => void;
  userEmail?: string | null;
  onApiKeySaved?: () => void;
  onApiKeyRemoved?: () => void;
};

export const PricingModal: React.FC<PricingModalProps> = ({
  isOpen,
  onClose,
  userEmail,
  onApiKeySaved,
  onApiKeyRemoved,
}) => {
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [hasCustomKey, setHasCustomKey] = useState(false);
  const [maskedKey, setMaskedKey] = useState<string | null>(null);
  const [keyStatusMessage, setKeyStatusMessage] = useState("");
  const [isSavingKey, setIsSavingKey] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    const fetchKeyInfo = async () => {
      try {
        const res = await fetch("/api/user/api-key");
        const data = await res.json();
        if (data.success) {
          setHasCustomKey(data.hasKey);
          setMaskedKey(data.maskedKey);
        }
      } catch {
        // Ignore fetch error
      }
    };

    void fetchKeyInfo();
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSaveApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setKeyStatusMessage("");

    if (!apiKeyInput.trim() || apiKeyInput.trim().length < 10) {
      setKeyStatusMessage("Please enter a valid Gemini API Key (starts with AIza...).");
      return;
    }

    setIsSavingKey(true);
    try {
      const res = await fetch("/api/user/api-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: apiKeyInput.trim() }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to save API key.");
      }

      setHasCustomKey(true);
      setMaskedKey(data.maskedKey);
      setApiKeyInput("");
      setKeyStatusMessage("API Key saved! Unlimited ATS analysis is now active.");
      onApiKeySaved?.();
      setTimeout(() => {
        onClose();
      }, 1200);
    } catch (err) {
      setKeyStatusMessage(err instanceof Error ? err.message : "Unable to save key.");
    } finally {
      setIsSavingKey(false);
    }
  };

  const handleRemoveApiKey = async () => {
    setKeyStatusMessage("");
    setIsSavingKey(true);
    try {
      const res = await fetch("/api/user/api-key", { method: "DELETE" });
      const data = await res.json();

      if (data.success) {
        setHasCustomKey(false);
        setMaskedKey(null);
        setKeyStatusMessage("Custom API Key removed.");
        onApiKeyRemoved?.();
      }
    } catch {
      setKeyStatusMessage("Unable to remove key.");
    } finally {
      setIsSavingKey(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/85 p-4 backdrop-blur-md transition-all"
      role="dialog"
      aria-modal="true"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative my-8 w-full max-w-5xl rounded-[32px] border border-white/10 bg-[#0d0d12] p-6 shadow-[0_32px_90px_rgba(0,0,0,0.8)] sm:p-8">
        {/* Close button */}
        <button
          onClick={onClose}
          type="button"
          className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/5 text-zinc-400 transition hover:bg-white/10 hover:text-white sm:right-6 sm:top-6"
          aria-label="Close modal"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Header */}
        <div className="text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-4 py-1.5 text-xs font-semibold text-violet-300">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Unlock Unlimited ATS Analyses</span>
          </div>

          <h2 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Choose Your Access Method
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-zinc-400">
            Select a plan below or <strong>Bring Your Own Gemini API Key</strong> to get 100% free unlimited ATS resume evaluations forever!
          </p>
        </div>

        {/* BYOK (Bring Your Own Key) Banner */}
        <div className="mt-6 rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-emerald-950/40 via-emerald-900/20 to-emerald-950/40 p-5 shadow-lg">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/20 text-emerald-300">
                <Key className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-emerald-200">
                  Option B: Use Your Own Gemini API Key (Free & Unlimited)
                </h3>
                <p className="mt-0.5 text-xs text-zinc-300">
                  Attach your free Google Gemini API key to run unlimited analyses without paying anything.
                </p>
              </div>
            </div>

            <a
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-emerald-400 underline underline-offset-4 hover:text-emerald-300"
            >
              <span>Get Free Key at AI Studio</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          {hasCustomKey ? (
            <div className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-emerald-500/30 bg-emerald-950/60 px-4 py-3 text-xs text-emerald-200">
              <div className="flex items-center gap-2">
                <Check className="h-4 w-4 text-emerald-400" />
                <span>Custom API Key Active: <strong>{maskedKey}</strong></span>
              </div>
              <button
                type="button"
                onClick={handleRemoveApiKey}
                disabled={isSavingKey}
                className="inline-flex items-center gap-1 text-xs text-rose-400 hover:text-rose-300 hover:underline"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Remove Key</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSaveApiKey} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <input
                  type={showKey ? "text" : "password"}
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="Paste your Gemini API key (AIzaSy...)"
                  className="w-full rounded-xl border border-white/10 bg-zinc-950 px-4 py-2.5 pr-10 text-xs text-white placeholder-zinc-500 outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => setShowKey(!showKey)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              <button
                type="submit"
                disabled={isSavingKey}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-600 px-5 text-xs font-semibold text-white shadow-md transition hover:bg-emerald-500 disabled:opacity-50"
              >
                <Key className="h-3.5 w-3.5" />
                <span>{isSavingKey ? "Saving Key..." : "Save Key & Unlock"}</span>
              </button>
            </form>
          )}

          {keyStatusMessage && (
            <p className="mt-2 text-xs font-medium text-emerald-300">{keyStatusMessage}</p>
          )}
        </div>

        <div className="my-6 flex items-center gap-4 text-[11px] uppercase tracking-widest text-zinc-500">
          <span className="h-px flex-1 bg-white/10" />
          <span>Option A: Select a Prepaid Plan</span>
          <span className="h-px flex-1 bg-white/10" />
        </div>

        {/* Pricing Cards Grid */}
        <div className="grid gap-6 md:grid-cols-3">
          {/* Basic Plan */}
          <div className="group relative flex flex-col rounded-3xl border border-white/10 bg-white/[0.03] p-6 transition-all duration-300 hover:border-violet-500/40 hover:bg-white/[0.05]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Basic Plan
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-300">
                <Zap className="h-4 w-4" />
              </div>
            </div>

            <div className="mt-4 flex items-baseline gap-1">
              <span className="text-3xl font-extrabold text-white">₹199</span>
              <span className="text-xs text-zinc-500">/ one-time</span>
            </div>
            <p className="mt-2 text-xs text-zinc-400">
              Ideal for quick single job application checks.
            </p>

            <ul className="mt-6 flex-1 space-y-3 border-t border-white/5 pt-5 text-xs text-zinc-300">
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                <span><strong>5 ATS Resume Analyses</strong></span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>Standard Keyword Matching</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>Download PNG & PDF Reports</span>
              </li>
              <li className="flex items-center gap-2.5 opacity-50">
                <X className="h-4 w-4 shrink-0" />
                <span>Constellation Map Details</span>
              </li>
            </ul>

            <button
              onClick={() => {
                alert("Basic Plan Selected! Payment gateway integration coming soon.");
              }}
              type="button"
              className="mt-6 w-full rounded-xl border border-white/10 bg-white/5 py-3 text-xs font-semibold text-white transition hover:border-violet-400/40 hover:bg-violet-500/20"
            >
              Get Basic Plan
            </button>
          </div>

          {/* Advanced Plan (Popular) */}
          <div className="group relative flex flex-col rounded-3xl border border-violet-500/50 bg-gradient-to-b from-violet-600/15 via-violet-900/10 to-transparent p-6 shadow-[0_0_40px_rgba(124,58,237,0.2)] transition-all duration-300 hover:border-violet-400">
            <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full border border-violet-400/40 bg-violet-600 px-3 py-0.5 text-[11px] font-bold text-white shadow-md">
              MOST POPULAR
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-violet-300">
                Advanced Plan
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-violet-400/30 bg-violet-500/20 text-violet-300">
                <Crown className="h-4 w-4" />
              </div>
            </div>

            <div className="mt-4 flex items-baseline gap-1">
              <span className="text-3xl font-extrabold text-white">₹499</span>
              <span className="text-xs text-zinc-400">/ one-time</span>
            </div>
            <p className="mt-2 text-xs text-zinc-300">
              Best value for active job seekers targeting multiple roles.
            </p>

            <ul className="mt-6 flex-1 space-y-3 border-t border-violet-500/20 pt-5 text-xs text-zinc-200">
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                <span><strong>25 ATS Resume Analyses</strong></span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>AI Improvement Suggestions</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>Full Intelligence Constellation Map</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>Analysis History & Comparison</span>
              </li>
            </ul>

            <button
              onClick={() => {
                alert("Advanced Plan Selected! Payment gateway integration coming soon.");
              }}
              type="button"
              className="mt-6 w-full rounded-xl border border-violet-400 bg-violet-600 py-3 text-xs font-semibold text-white shadow-lg shadow-violet-600/30 transition hover:bg-violet-500"
            >
              Get Advanced Plan
            </button>
          </div>

          {/* Premiere Plan */}
          <div className="group relative flex flex-col rounded-3xl border border-white/10 bg-white/[0.03] p-6 transition-all duration-300 hover:border-sky-500/40 hover:bg-white/[0.05]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-sky-400">
                Premiere Plan
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-sky-400/30 bg-sky-500/10 text-sky-300">
                <ShieldCheck className="h-4 w-4" />
              </div>
            </div>

            <div className="mt-4 flex items-baseline gap-1">
              <span className="text-3xl font-extrabold text-white">₹999</span>
              <span className="text-xs text-zinc-500">/ unlimited</span>
            </div>
            <p className="mt-2 text-xs text-zinc-400">
              Unlimited access for power users & professional career coaches.
            </p>

            <ul className="mt-6 flex-1 space-y-3 border-t border-white/5 pt-5 text-xs text-zinc-300">
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                <span><strong>Unlimited ATS Analyses</strong></span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>Priority AI Processing Speed</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>AI Live Resume Optimization</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>Priority 1-on-1 Support</span>
              </li>
            </ul>

            <button
              onClick={() => {
                alert("Premiere Plan Selected! Payment gateway integration coming soon.");
              }}
              type="button"
              className="mt-6 w-full rounded-xl border border-sky-400/30 bg-sky-500/10 py-3 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/20"
            >
              Get Premiere Plan
            </button>
          </div>
        </div>

        {/* Footer info */}
        <div className="mt-6 text-center text-xs text-zinc-500">
          Signed in as: <span className="text-zinc-300 font-medium">{userEmail || "User"}</span> • Secure checkout & instant key activation
        </div>
      </div>
    </div>
  );
};
