import { Loader2, Plus, Sparkles, Trash2 } from "lucide-react";

export function SectionHeader({
  eyebrow,
  title,
  onAdd,
  addLabel,
}: {
  eyebrow: string;
  title: string;
  onAdd: () => void;
  addLabel: string;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p className="text-sm uppercase tracking-[0.2em] text-zinc-500">
          {eyebrow}
        </p>
        <h2 className="mt-2 text-2xl font-semibold">{title}</h2>
      </div>
      <button
        type="button"
        onClick={onAdd}
        className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-950 transition hover:border-zinc-500 hover:bg-zinc-900"
        aria-label={addLabel}
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

export function SectionError({ message }: { message?: string }) {
  if (!message) {
    return null;
  }

  return (
    <p className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">
      {message}
    </p>
  );
}

export function EntryCard({
  label,
  canDelete,
  onDelete,
  children,
}: {
  label: string;
  canDelete: boolean;
  onDelete: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl glass-card glass-card-hover p-4 animate-scale-in">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm font-medium text-zinc-300">{label}</p>
        {canDelete && (
          <button
            type="button"
            onClick={onDelete}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 transition-all duration-300 hover:bg-red-500/10 hover:text-red-400 hover:shadow-[0_0_12px_rgba(239,68,68,0.15)]"
            aria-label={`Remove ${label}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
      <div className="mt-4 space-y-4">{children}</div>
    </div>
  );
}

export function Field({
  label,
  value,
  placeholder,
  onChange,
  type = "text",
  inputMode,
}: {
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  type?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm text-zinc-400">{label}</span>
      <input
        type={type}
        inputMode={inputMode}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="w-full rounded-xl border border-zinc-700/60 bg-zinc-950/80 px-4 py-3 outline-none transition-all duration-300 focus:border-violet-400/50 focus:shadow-[0_0_15px_rgba(139,92,246,0.1)] focus:bg-zinc-950"
      />
    </label>
  );
}

export function TextAreaField({
  label,
  value,
  placeholder,
  onChange,
  onImprove,
  isImproving = false,
}: {
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
  onImprove?: () => void;
  isImproving?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-2 block whitespace-nowrap text-sm text-zinc-400">
        {label}
      </span>

      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        rows={5}
        className="w-full resize-none rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3 outline-none transition focus:border-zinc-400"
      />

      {onImprove && (
        <div className="mt-2 flex justify-end">
          <button
            type="button"
            onClick={onImprove}
            disabled={isImproving}
            className="shimmer-btn inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-violet-500/30 bg-violet-500/10 px-3 py-1.5 text-xs font-semibold text-violet-300 transition-all duration-300 hover:bg-violet-500/20 hover:border-violet-400/50 hover:shadow-[0_0_20px_rgba(139,92,246,0.2)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isImproving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {isImproving ? "Improving..." : "Improve with AI"}
          </button>
        </div>
      )}
    </label>
  );
}
