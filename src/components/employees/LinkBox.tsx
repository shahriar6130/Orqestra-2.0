"use client";
import { Check, Copy } from "lucide-react";
import { useState } from "react";

/** Shows an invite or password-reset link once, with a copy button (used when no email service is set up). */
export function LinkBox({ link, reset = false }: { link: string; reset?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-control border border-line bg-tint p-3">
      <p className="mb-2 text-[13px] text-ink">No email service is set up, so send this link to the person yourself. {reset ? "It works for 2 hours and only once." : "It works for 72 hours."}</p>
      <div className="flex items-center gap-2">
        <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className="h-10 min-w-0 flex-1 rounded-control border border-line bg-surface px-3 font-mono text-[13px] text-ink" aria-label={reset ? "Password reset link" : "Invite link"} />
        <button
          type="button"
          onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
          className="inline-flex h-10 items-center gap-1.5 rounded-control border border-line bg-surface px-3 text-[14px] text-ink hover:bg-tint"
        >
          {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}
