"use client";
// The company logo: shows the current one, takes a new PNG/JPEG/WebP (shrunk in the browser first),
// or removes it. Changing it needs the Super Admin's password.
import { ImagePlus } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import { saveLogoAction, type CompanyState } from "@/app/(app)/settings/company-actions";
import { compressLogo, LOGO_MAX_INPUT_BYTES } from "@/lib/compress-logo";
import { LOGO_MAX_BYTES } from "@/lib/setup-schema";

const field = "h-11 w-full max-w-[320px] rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand";

export function LogoForm({ hasLogo, name }: { hasLogo: boolean; name: string }) {
  const [state, action, pending] = useActionState<CompanyState, FormData>(saveLogoAction, {});
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  async function pick(picked: File | undefined) {
    setProblem(null);
    if (!picked) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(picked.type)) return setProblem("Use a PNG, JPEG or WebP image.");
    if (picked.size > LOGO_MAX_INPUT_BYTES) return setProblem("Choose an image smaller than 25 MB.");
    let small = picked;
    try { small = await compressLogo(picked); } catch { return setProblem("This image could not be read. Try a different file."); }
    if (small.size > LOGO_MAX_BYTES) return setProblem("This image is still too large after shrinking. Try a simpler logo.");
    setFile(small);
    setPreview((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(small); });
  }

  const shown = preview ?? (hasLogo ? `/api/branding/logo?v=${version}` : null);
  return (
    <form action={(fd) => { if (file) fd.set("logo", file); action(fd); setVersion((v) => v + 1); }} className="grid max-w-[720px] gap-4 sm:grid-cols-[auto_1fr] sm:items-start sm:gap-8">
      <div className="grid size-28 shrink-0 place-items-center border border-line bg-white">
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown} alt="Current company logo" className="size-24 object-contain" />
        ) : <span aria-label="No logo yet" className="font-display text-[40px] text-brand-strong">{name.charAt(0).toUpperCase()}</span>}
      </div>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => input.current?.click()} className="inline-flex h-10 items-center gap-2 border border-line px-4 text-[15px] text-ink hover:bg-tint"><ImagePlus size={16} aria-hidden />{hasLogo || file ? "Choose a new logo" : "Choose a logo"}</button>
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Company logo file" onChange={(e) => pick(e.target.files?.[0])} />
          {file ? <span className="text-[14px] text-muted">{file.name === "logo" ? "New logo ready" : file.name}</span> : <span className="text-[13px] text-muted">PNG, JPEG or WebP. Large images are shrunk for you.</span>}
        </div>
        <div>
          <label className="mb-1.5 block text-[13px] font-medium text-ink" htmlFor="logo-password">Your password (to confirm)</label>
          <input id="logo-password" name="password" type="password" autoComplete="current-password" className={field} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={pending || !file} className="inline-flex h-11 items-center bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted">{pending ? "Saving…" : "Save logo"}</button>
          {hasLogo ? <button type="submit" name="remove" value="1" disabled={pending} className="inline-flex h-11 items-center bg-danger px-5 text-[15px] font-medium text-white hover:bg-[#98201f] disabled:opacity-60">Remove logo</button> : null}
        </div>
        {problem ? <p role="alert" className="text-[13px] text-danger">{problem}</p> : null}
        {state.error ? <p role="alert" className="text-[13px] text-danger">{state.error}</p> : null}
        {state.ok ? <p role="status" className="text-[13px] text-success">{state.ok}</p> : null}
      </div>
    </form>
  );
}
