"use client";
// Welcome and first-run setup (Plan 5.1, M1). Owner: Person A.
// One question per screen, large type, soft motion. All answers are held in
// state and sent in a single server action at the end.
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, ImagePlus } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { INDUSTRIES, LOGO_MAX_BYTES, SIZE_BANDS } from "@/lib/setup-schema";
import { SetupConnectionsSchema } from "@/lib/setup-connections";
import { compressLogo, LOGO_MAX_INPUT_BYTES } from "@/lib/compress-logo";
import { BrandPanel, headlineSize } from "@/components/auth/BrandPanel";
import { DemoButton } from "@/components/auth/DemoButton";
import { ModelPicker } from "./ModelPicker";
import { submitSetup } from "./actions";
import { DatabaseUrlField } from "./DatabaseUrlField";

type Values = {
  name: string;
  legalName: string;
  industry: string;
  sizeBand: string;
  website: string;
  phone: string;
  address: string;
  workStart: string;
  databaseUrl: string;
  aiProvider: string;
  aiUrl: string;
  aiModel: string;
  ownerName: string;
  ownerEmail: string;
  password: string;
  confirmPassword: string;
  adminName: string;
  adminEmail: string;
};

const EMPTY: Values = {
  name: "",
  legalName: "",
  industry: "",
  sizeBand: "",
  website: "",
  phone: "",
  address: "",
  workStart: "09:30",
  databaseUrl: "postgresql://postgres@localhost:5432/orqestra",
  aiProvider: "configured",
  aiUrl: "",
  aiModel: "",
  ownerName: "",
  ownerEmail: "",
  password: "",
  confirmPassword: "",
  adminName: "",
  adminEmail: "",
};

type StepId = "hello" | "intro" | "name" | "about" | "contact" | "logo" | "connections" | "owner" | "admin";
const STEPS: StepId[] = ["hello", "intro", "name", "about", "contact", "logo", "connections", "owner", "admin"];

// Which step holds each server-validated field, so an error returns the person to it.
const FIELD_STEP: Record<string, StepId> = {
  name: "name",
  legalName: "contact",
  industry: "about",
  sizeBand: "about",
  website: "contact",
  phone: "contact",
  address: "contact",
  workStart: "about",
  logo: "logo",
  databaseUrl: "connections",
  aiProvider: "connections",
  aiUrl: "connections",
  aiModel: "connections",
  ownerName: "owner",
  ownerEmail: "owner",
  password: "owner",
  confirmPassword: "owner",
  adminName: "admin",
  adminEmail: "admin",
};

const field =
  "h-12 w-full rounded-control border border-line bg-surface px-4 text-[16px] text-ink outline-none transition-colors duration-fast ease-standard placeholder:text-muted/70 hover:border-muted/40 focus:border-brand aria-[invalid=true]:border-danger";

const primary =
  "group inline-flex h-12 items-center justify-center gap-2 rounded-control bg-action px-6 text-[15px] font-medium text-on-action transition-all duration-fast ease-standard hover:bg-action-hover active:scale-[0.98] disabled:bg-chip disabled:text-muted";

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`h-10 rounded-full border px-4 text-[14px] transition-all duration-fast ease-standard active:scale-[0.97] ${
        selected ? "border-action bg-action text-on-action" : "border-line bg-surface text-ink hover:border-muted/50 hover:bg-tint"
      }`}
    >
      {children}
    </button>
  );
}

function Label({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-medium text-ink">
      {children}
    </label>
  );
}

function Err({ children }: { children?: React.ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="mt-1.5 text-[13px] text-danger">
      {children}
    </p>
  );
}

export function SetupFlow({ demo, demoUnavailable, localDatabase }: { demo: boolean; demoUnavailable: boolean; localDatabase: boolean }) {
  const [step, setStep] = useState<StepId>("hello");
  const [dir, setDir] = useState<"forward" | "back">("forward");
  const [v, setV] = useState<Values>(EMPTY);
  const [logo, setLogo] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [showPw, setShowPw] = useState(false);
  const [pending, startTransition] = useTransition();
  const index = STEPS.indexOf(step);
  const split = step !== "hello" && step !== "intro";
  const headline = v.name.trim() || "Your company";

  const set = <K extends keyof Values>(k: K, val: Values[K]) => {
    setV((p) => ({ ...p, [k]: val }));
    if (errors[k]) setErrors((p) => ({ ...p, [k]: "" }));
  };

  // "Hello" holds for a moment, then the welcome line takes over by itself.
  useEffect(() => {
    if (step !== "hello") return;
    const t = setTimeout(() => go("intro"), 2600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  function go(next: StepId) {
    setDir(STEPS.indexOf(next) >= index ? "forward" : "back");
    setStep(next);
  }
  const back = () => go(STEPS[Math.max(0, index - 1)] === "hello" ? "intro" : STEPS[index - 1]);

  function next() {
    const e: Record<string, string> = {};
    if (step === "name" && v.name.trim().length < 2) e.name = "Enter the company name";
    if (step === "about" && !/^\d{2}:\d{2}$/.test(v.workStart)) e.workStart = "Choose a start time";
    if (step === "connections" && localDatabase && !v.databaseUrl.trim()) e.databaseUrl = "Enter the configured PostgreSQL URL";
    // Issue #7: check the AI settings on this step, not only when the last step submits.
    if (step === "connections") {
      const ai = SetupConnectionsSchema.safeParse({ aiProvider: v.aiProvider, aiUrl: v.aiUrl, aiModel: v.aiModel });
      if (!ai.success) for (const issue of ai.error.issues) e[String(issue.path[0])] ??= issue.message;
      if (e.aiUrl && v.aiUrl.trim() && !v.aiUrl.includes("://")) e.aiUrl = "Start the address with http:// or https://, for example http://localhost:11434.";
    }
    if (step === "contact" && v.website.trim()) {
      try {
        new URL(v.website.trim());
      } catch {
        e.website = "Enter a full address, starting with https://";
      }
    }
    if (Object.keys(e).length) return setErrors(e);
    setErrors({});
    go(STEPS[index + 1]);
  }

  async function pickLogo(picked: File | undefined) {
    if (!picked) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(picked.type)) {
      return setErrors({ logo: "Use a PNG, JPEG or WebP image" });
    }
    if (picked.size > LOGO_MAX_INPUT_BYTES) return setErrors({ logo: "Choose an image smaller than 25 MB" });
    // Issue #6: large images are resized and compressed here, so they never reach the server at full size.
    let file = picked;
    try { file = await compressLogo(picked); }
    catch { return setErrors({ logo: "This image could not be read. Try a different PNG, JPEG or WebP file." }); }
    if (file.size > LOGO_MAX_BYTES) return setErrors({ logo: "This image is still too large after compressing. Try a simpler logo." });
    setErrors({});
    setLogo(file);
    setPreview((old) => {
      if (old) URL.revokeObjectURL(old);
      return URL.createObjectURL(file);
    });
  }

  function toAdmin() {
    const e: Record<string, string> = {};
    if (v.ownerName.trim().length < 2) e.ownerName = "Enter your name";
    if (!/^\S+@\S+\.\S+$/.test(v.ownerEmail.trim())) e.ownerEmail = "Enter a valid email address";
    if (v.password.length < 12) e.password = "Use at least 12 characters";
    if (v.confirmPassword !== v.password) e.confirmPassword = "The two passwords do not match";
    if (Object.keys(e).length) return setErrors(e);
    setErrors({});
    go("admin");
  }

  function finish(skipAdmin = false) {
    const e: Record<string, string> = {};
    const adminName = skipAdmin ? "" : v.adminName.trim();
    const adminEmail = skipAdmin ? "" : v.adminEmail.trim();
    if (adminName || adminEmail) {
      if (adminName.length < 2) e.adminName = "Enter the admin's name";
      if (!/^\S+@\S+\.\S+$/.test(adminEmail)) e.adminEmail = "Enter a valid email address";
      else if (adminEmail.toLowerCase() === v.ownerEmail.trim().toLowerCase()) e.adminEmail = "Use a different email from your own";
    }
    if (Object.keys(e).length) return setErrors(e);
    setErrors({});
    setFormError(null);

    const fd = new FormData();
    (Object.keys(v) as (keyof Values)[]).forEach((k) => fd.append(k, skipAdmin && (k === "adminName" || k === "adminEmail") ? "" : v[k]));
    if (logo) fd.append("logo", logo);

    startTransition(async () => {
      let res: Awaited<ReturnType<typeof submitSetup>> | undefined;
      try {
        res = await submitSetup({}, fd); // redirects to /dashboard on success
      } catch (e) {
        // A redirect to /dashboard is how Next reports success: let it through.
        if (typeof (e as { digest?: unknown })?.digest === "string" && (e as { digest: string }).digest.startsWith("NEXT_REDIRECT")) throw e;
        // Anything else means the request itself failed (for example a file over the size limit): say so.
        setFormError("We couldn't save your company. Check your connection and try again, or choose a smaller logo.");
        return;
      }
      if (res?.fieldErrors) {
        setErrors(res.fieldErrors);
        const first = Object.keys(res.fieldErrors)[0];
        go(FIELD_STEP[first] ?? "owner");
      }
      if (res?.error) setFormError(res.error);
      if (res?.error && !res.fieldErrors) go(res.error.toLowerCase().includes("logo") ? "logo" : "owner");
    });
  }

  const progress = useMemo(() => Math.max(0, (index - 1) / (STEPS.length - 2)), [index]);
  const onEnter = (action: () => void) => (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      action();
    }
  };

  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (step === "name") nameRef.current?.focus();
  }, [step]);

  return (
    <div className={`relative flex min-h-dvh overflow-hidden bg-surface ${split ? "flex-col md:flex-row" : "flex-col"}`}>
      {/* Drag area so the window can be moved by its top edge (Tauri, macOS overlay title bar). */}
      <div data-tauri-drag-region className="fixed inset-x-0 top-0 z-20 h-8" aria-hidden />

      {/* Progress: a hairline at the top, shown once the questions begin. */}
      <div
        aria-hidden
        className={`absolute inset-x-0 top-0 z-10 h-[2px] bg-transparent transition-opacity duration-slow ${split ? "md:left-[max(360px,42%)]" : ""} ${index >= 2 ? "opacity-100" : "opacity-0"}`}
      >
        <div className="h-full bg-brand transition-[width] duration-slow ease-out-soft" style={{ width: `${progress * 100}%` }} />
      </div>

      {index >= 3 ? (
        <button
          type="button"
          onClick={back}
          disabled={pending}
          className="absolute left-6 top-12 z-30 inline-flex h-9 items-center gap-1.5 rounded-control px-2 text-[14px] text-muted transition-colors duration-fast hover:text-ink max-md:top-[212px] md:left-[calc(max(360px,42%)+2.5rem)]"
        >
          <ArrowLeft size={16} aria-hidden /> Back
        </button>
      ) : null}

      {split ? (
        <BrandPanel brand={{ name: v.name.trim() || "Orqestra", logoUrl: preview ?? undefined }} className="md:w-[42%] md:min-w-[360px] md:shrink-0">
          <p className="mb-4 text-[14px] font-medium text-white/80">{step === "admin" ? "Last step" : `Step ${index - 1} of ${STEPS.length - 2}`}</p>
          <h2 className={`break-words font-display font-normal tracking-normal ${headlineSize(headline)}`}>{headline}</h2>
        </BrandPanel>
      ) : null}

      <main className={`relative z-10 flex flex-1 items-center py-16 ${split ? "justify-start px-6 md:px-16" : "justify-center px-6"}`}>
        <div key={step} className={`w-full ${step === "hello" || step === "intro" ? "max-w-[640px] text-center" : "max-w-[520px]"} step-${dir}`}>
          {step === "hello" ? (
            <h1 className="hello font-display text-[88px] font-normal leading-none tracking-normal text-ink max-md:text-[64px]">Hello</h1>
          ) : null}

          {step === "intro" ? (
            <div className="flex flex-col items-center">
              <p className="mb-3 text-[15px] font-medium text-muted">Welcome to Orqestra</p>
              <h1 className="rise font-display text-[52px] font-normal leading-[60px] tracking-normal text-ink max-md:text-[38px] max-md:leading-[46px]">
                Let&rsquo;s set up your company
              </h1>
              <button type="button" onClick={() => go("name")} autoFocus className={`${primary} rise mt-10`} style={{ animationDelay: "350ms" }}>
                Get started
                <ArrowRight size={18} aria-hidden className="transition-transform duration-fast group-hover:translate-x-0.5" />
              </button>
              {demo ? (
                <div className="rise mt-3" style={{ animationDelay: "500ms" }}>
                  <DemoButton variant="link" />
                </div>
              ) : null}
              {demoUnavailable ? (
                <p role="alert" className="mt-3 text-[13px] text-danger">
                  The demo company is unavailable. You can still set up your company.
                </p>
              ) : null}
            </div>
          ) : null}

          {step === "name" ? (
            <div>
              <h2 className="rise font-display text-[40px] font-normal leading-[48px] tracking-normal text-ink max-md:text-[32px] max-md:leading-[40px]">
                What&rsquo;s your company called?
              </h2>
              <div className="rise mt-8" style={{ animationDelay: "120ms" }}>
                <input
                  ref={nameRef}
                  aria-label="Company name"
                  value={v.name}
                  onChange={(e) => set("name", e.target.value)}
                  onKeyDown={onEnter(next)}
                  autoComplete="organization"
                  placeholder="Company name"
                  aria-invalid={Boolean(errors.name)}
                  className="h-14 w-full border-0 border-b border-line bg-transparent px-0 font-display text-[28px] text-ink outline-none transition-colors duration-base placeholder:text-muted/50 focus:border-brand aria-[invalid=true]:border-danger"
                />
                <Err>{errors.name}</Err>
              </div>
              <div className="rise mt-10" style={{ animationDelay: "220ms" }}>
                <button type="button" onClick={next} className={primary}>
                  Continue <ArrowRight size={18} aria-hidden className="transition-transform duration-fast group-hover:translate-x-0.5" />
                </button>
              </div>
            </div>
          ) : null}

          {step === "about" ? (
            <div>
              <h2 className="rise font-display text-[36px] font-normal leading-[44px] tracking-normal text-ink max-md:text-[30px]">
                Tell us about {v.name.trim() || "your company"}
              </h2>

              <div className="mt-9 flex flex-col gap-7">
                <div className="rise" style={{ animationDelay: "80ms" }}>
                  <p className="mb-2.5 text-[13px] font-medium text-ink">Industry</p>
                  <div className="flex flex-wrap gap-2">
                    {INDUSTRIES.map((i) => (
                      <Chip key={i} selected={v.industry === i} onClick={() => set("industry", v.industry === i ? "" : i)}>
                        {i}
                      </Chip>
                    ))}
                  </div>
                </div>

                <div className="rise" style={{ animationDelay: "140ms" }}>
                  <p className="mb-2.5 text-[13px] font-medium text-ink">Team size</p>
                  <div className="flex flex-wrap gap-2">
                    {SIZE_BANDS.map((s) => (
                      <Chip key={s} selected={v.sizeBand === s} onClick={() => set("sizeBand", v.sizeBand === s ? "" : s)}>
                        {s}
                      </Chip>
                    ))}
                  </div>
                </div>

                <div className="rise" style={{ animationDelay: "200ms" }}>
                  <Label htmlFor="workStart">Work day starts at</Label>
                  <input id="workStart" type="time" value={v.workStart} onChange={(e) => set("workStart", e.target.value)} className={`${field} w-44`} />
                  <Err>{errors.workStart}</Err>
                </div>
              </div>

              <div className="rise mt-10 flex items-center gap-4" style={{ animationDelay: "260ms" }}>
                <button type="button" onClick={next} className={primary}>
                  Continue <ArrowRight size={18} aria-hidden className="transition-transform duration-fast group-hover:translate-x-0.5" />
                </button>
              </div>
            </div>
          ) : null}

          {step === "contact" ? (
            <div>
              <h2 className="rise font-display text-[36px] font-normal leading-[44px] tracking-normal text-ink max-md:text-[30px]">
                How can people reach you?
              </h2>

              <div className="rise mt-9 grid gap-4" style={{ animationDelay: "100ms" }}>
                <div>
                  <Label htmlFor="phone">Phone</Label>
                  <input id="phone" type="tel" value={v.phone} onChange={(e) => set("phone", e.target.value)} autoComplete="tel" className={field} autoFocus />
                </div>
                <div>
                  <Label htmlFor="website">Website</Label>
                  <input
                    id="website"
                    value={v.website}
                    onChange={(e) => set("website", e.target.value)}
                    onKeyDown={onEnter(next)}
                    placeholder="https://"
                    aria-invalid={Boolean(errors.website)}
                    className={field}
                  />
                  <Err>{errors.website}</Err>
                </div>
                <div>
                  <Label htmlFor="address">Address</Label>
                  <input id="address" value={v.address} onChange={(e) => set("address", e.target.value)} onKeyDown={onEnter(next)} autoComplete="street-address" className={field} />
                </div>
              </div>

              <div className="rise mt-10 flex items-center gap-4" style={{ animationDelay: "180ms" }}>
                <button type="button" onClick={next} className={primary}>
                  Continue <ArrowRight size={18} aria-hidden className="transition-transform duration-fast group-hover:translate-x-0.5" />
                </button>
                <button type="button" onClick={next} className="text-[14px] text-muted transition-colors duration-fast hover:text-ink">
                  Skip
                </button>
              </div>
            </div>
          ) : null}

          {step === "logo" ? (
            <div>
              <h2 className="rise font-display text-[36px] font-normal leading-[44px] tracking-normal text-ink">Add your logo</h2>

              <label
                className="rise group relative mt-9 flex size-40 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-muted/50 bg-tint/60 transition-all duration-base ease-out-soft hover:scale-[1.03] hover:border-brand hover:bg-tint focus-within:border-brand"
                style={{ animationDelay: "100ms" }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void pickLogo(e.dataTransfer.files?.[0]);
                }}
              >
                <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void pickLogo(e.target.files?.[0])} aria-label="Company logo" />
                {preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={preview} alt="Your logo" className="pop size-full object-cover" />
                ) : (
                  <span className="flex flex-col items-center gap-2 text-muted transition-colors duration-fast group-hover:text-brand">
                    <ImagePlus size={28} aria-hidden />
                    <span className="text-[13px]">Choose a file</span>
                  </span>
                )}
              </label>
              <Err>{errors.logo}</Err>
              <p className="rise mt-4 text-[13px] text-muted" style={{ animationDelay: "160ms" }}>
                PNG, JPEG or WebP. Large images are resized automatically.
              </p>

              <div className="rise mt-10 flex items-center gap-4" style={{ animationDelay: "220ms" }}>
                <button type="button" onClick={next} className={primary}>
                  Continue <ArrowRight size={18} aria-hidden className="transition-transform duration-fast group-hover:translate-x-0.5" />
                </button>
                {!logo ? (
                  <button type="button" onClick={next} className="text-[14px] text-muted transition-colors duration-fast hover:text-ink">
                    Skip
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {step === "connections" ? (
            <div>
              <h2 className="font-display text-[36px] leading-[44px] text-ink">Connect your workspace</h2>
              <p className="mt-2 text-sm text-muted">{localDatabase ? "Choose the PostgreSQL database for this company and the AI service for agents and hiring." : "This installation uses its server database. Choose the AI service for agents and hiring."}</p>
              <div className="mt-5 grid gap-4">
                {localDatabase ? <DatabaseUrlField field={field} value={v.databaseUrl} error={errors.databaseUrl} change={(url) => set("databaseUrl", url)} /> : null}
                <div><Label htmlFor="aiProvider">Agent / AI provider</Label><select id="aiProvider" className={field} value={v.aiProvider} onChange={(e) => { set("aiProvider", e.target.value); set("aiModel", ""); }}>
                  <option value="configured">Use server configuration</option><option value="mock">Mock (no external service)</option><option value="http">OpenAI-compatible HTTP</option><option value="ollama">Ollama</option><option value="anthropic">Anthropic</option>
                </select><Err>{errors.aiProvider}</Err></div>
                {v.aiProvider !== "configured" && v.aiProvider !== "mock" ? <>
                  <div><Label htmlFor="aiUrl">Agent / AI service URL</Label><input id="aiUrl" type="url" maxLength={512} className={field} value={v.aiUrl} onChange={(e) => { set("aiUrl", e.target.value); set("aiModel", ""); }} /><Err>{errors.aiUrl}</Err></div>
                  <div><Label htmlFor="aiModel">AI model</Label><ModelPicker provider={v.aiProvider} url={v.aiUrl} field={field} value={v.aiModel} change={(value) => set("aiModel", value)} /><Err>{errors.aiModel}</Err></div>
                  <p className="text-xs text-muted">Configure API tokens on the server; do not paste tokens into the URL.</p>
                </> : null}
              </div>
              <button type="button" onClick={next} className={`${primary} mt-6`}>Continue <ArrowRight size={16} aria-hidden /></button>
            </div>
          ) : null}

          {step === "owner" ? (
            <div>
              <h2 className="rise font-display text-[36px] font-normal leading-[44px] tracking-normal text-ink">Create your account</h2>

              {formError && !Object.keys(errors).some(Boolean) ? (
                <p role="alert" className="mt-4 text-[14px] text-danger">
                  {formError}
                </p>
              ) : null}

              <div className="rise mt-8 grid gap-4" style={{ animationDelay: "100ms" }}>
                <div>
                  <Label htmlFor="ownerName">Your name</Label>
                  <input id="ownerName" value={v.ownerName} onChange={(e) => set("ownerName", e.target.value)} autoComplete="name" aria-invalid={Boolean(errors.ownerName)} className={field} autoFocus />
                  <Err>{errors.ownerName}</Err>
                </div>
                <div>
                  <Label htmlFor="ownerEmail">Work email</Label>
                  <input id="ownerEmail" type="email" value={v.ownerEmail} onChange={(e) => set("ownerEmail", e.target.value)} autoComplete="email" aria-invalid={Boolean(errors.ownerEmail)} className={field} />
                  <Err>{errors.ownerEmail}</Err>
                </div>
                <div>
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPw ? "text" : "password"}
                      value={v.password}
                      onChange={(e) => set("password", e.target.value)}
                      autoComplete="new-password"
                      placeholder="At least 12 characters"
                      aria-invalid={Boolean(errors.password)}
                      className={`${field} pr-11`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((s) => !s)}
                      aria-label={showPw ? "Hide password" : "Show password"}
                      className="absolute right-1 top-1 inline-flex size-10 items-center justify-center rounded-control text-muted transition-colors duration-fast hover:text-ink"
                    >
                      {showPw ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
                    </button>
                  </div>
                  <Err>{errors.password}</Err>
                </div>
                <div>
                  <Label htmlFor="confirmPassword">Confirm password</Label>
                  <input
                    id="confirmPassword"
                    type={showPw ? "text" : "password"}
                    value={v.confirmPassword}
                    onChange={(e) => set("confirmPassword", e.target.value)}
                    onKeyDown={onEnter(toAdmin)}
                    autoComplete="new-password"
                    aria-invalid={Boolean(errors.confirmPassword)}
                    className={field}
                  />
                  <Err>{errors.confirmPassword}</Err>
                </div>
              </div>

              <div className="rise mt-10" style={{ animationDelay: "180ms" }}>
                <button type="button" onClick={toAdmin} className={primary}>
                  Continue <ArrowRight size={18} aria-hidden className="transition-transform duration-fast group-hover:translate-x-0.5" />
                </button>
              </div>
            </div>
          ) : null}

          {step === "admin" ? (
            <div>
              <h2 className="rise font-display text-[36px] font-normal leading-[44px] tracking-normal text-ink">Add another administrator?</h2>
              <p className="rise mt-3 text-[15px] leading-6 text-muted" style={{ animationDelay: "60ms" }}>
                A second admin can run the company if you are away. They get an invite to choose their own password. You can do this later too.
              </p>

              {formError && !Object.keys(errors).some(Boolean) ? (
                <p role="alert" className="mt-4 text-[14px] text-danger">
                  {formError}
                </p>
              ) : null}

              <div className="rise mt-8 grid gap-4" style={{ animationDelay: "120ms" }}>
                <div>
                  <Label htmlFor="adminName">Their name</Label>
                  <input id="adminName" value={v.adminName} onChange={(e) => set("adminName", e.target.value)} autoComplete="off" aria-invalid={Boolean(errors.adminName)} className={field} autoFocus />
                  <Err>{errors.adminName}</Err>
                </div>
                <div>
                  <Label htmlFor="adminEmail">Their work email</Label>
                  <input id="adminEmail" type="email" value={v.adminEmail} onChange={(e) => set("adminEmail", e.target.value)} onKeyDown={onEnter(() => finish())} autoComplete="off" aria-invalid={Boolean(errors.adminEmail)} className={field} />
                  <Err>{errors.adminEmail}</Err>
                </div>
              </div>

              <div className="rise mt-10 flex items-center gap-4" style={{ animationDelay: "200ms" }}>
                <button type="button" onClick={() => finish()} disabled={pending} className={primary}>
                  {pending ? (
                    <>
                      <span className="spinner" aria-hidden /> Setting up {v.name.trim() || "your company"}
                    </>
                  ) : (
                    <>
                      Create company <Check size={18} aria-hidden />
                    </>
                  )}
                </button>
                <button type="button" onClick={() => finish(true)} disabled={pending} className="text-[14px] text-muted transition-colors duration-fast hover:text-ink disabled:opacity-50">
                  Skip for now
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </main>
    </div>
  );
}
