"use client";
// Pick or drop a file, choose who gets it, add a note, and watch it upload.
import { FileUp, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { RecipientPicker, type Person } from "@/components/mail/RecipientPicker";
import { humanSize, MAX_FILE_BYTES, NOTE_MAX } from "@/lib/file-share";

export function FileUploader({ people }: { people: Person[] }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [over, setOver] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0); // remounting clears the recipients and the note
  const input = useRef<HTMLInputElement>(null);

  function pick(f: File | undefined) {
    setDone(null);
    if (!f) return;
    if (f.size > MAX_FILE_BYTES) { setError(`Files can be up to ${humanSize(MAX_FILE_BYTES)}.`); setFile(null); return; }
    setError(null); setFile(f);
  }

  function send(form: HTMLFormElement) {
    if (!file) { setError("Choose a file to share."); return; }
    const data = new FormData(form);
    data.set("file", file);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/share");
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => {
      setProgress(null);
      let body: { error?: string } = {};
      try { body = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
      if (xhr.status >= 200 && xhr.status < 300) {
        setDone(`${file.name} was shared.`); setFile(null); setError(null); setFormKey((k) => k + 1); router.refresh();
      } else setError(body.error ?? "The file could not be shared. Try again.");
    };
    xhr.onerror = () => { setProgress(null); setError("The connection dropped. Try again."); };
    setError(null); setDone(null); setProgress(0);
    xhr.send(data);
  }

  const busy = progress !== null;
  return (
    <form key={formKey} onSubmit={(e) => { e.preventDefault(); if (!busy) send(e.currentTarget); }} className="flex flex-col gap-5">
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]); }}
        className={`flex flex-col items-center justify-center gap-3 border border-dashed px-6 py-9 text-center transition-colors duration-base ${over ? "border-brand bg-tint" : "border-line bg-white/40"}`}>
        <FileUp size={32} strokeWidth={1.3} aria-hidden className="text-brand-strong" />
        {file ? (
          <p className="flex items-center gap-2 text-[15px] text-ink"><span className="font-medium">{file.name}</span><span className="text-muted">{humanSize(file.size)}</span>
            <button type="button" aria-label="Remove the chosen file" onClick={() => { setFile(null); if (input.current) input.current.value = ""; }} className="grid size-6 place-items-center text-muted hover:text-ink"><X size={15} aria-hidden /></button></p>
        ) : <p className="text-[15px] text-ink">Drop a file here, or <button type="button" onClick={() => input.current?.click()} className="text-brand-strong underline underline-offset-4">browse</button></p>}
        <p className="text-[13px] text-muted">Up to {humanSize(MAX_FILE_BYTES)}</p>
        <input ref={input} type="file" className="sr-only" aria-label="Choose a file" onChange={(e) => pick(e.target.files?.[0])} />
      </div>
      <RecipientPicker name="to" label="To" people={people} />
      <div className="flex items-start gap-3">
        <label htmlFor="share-note" className="w-14 shrink-0 pt-2 text-[14px] text-muted">Note</label>
        <textarea id="share-note" name="note" rows={2} maxLength={NOTE_MAX} placeholder="Optional: what is this file?" className="min-w-0 flex-1 resize-none border-b border-line bg-transparent py-2 text-[15px] text-ink outline-none placeholder:text-muted/70 focus:border-brand" />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={busy} className="inline-flex h-11 items-center gap-2 bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted">{busy ? `Uploading ${progress}%` : "Share file"}</button>
        {busy ? <div role="progressbar" aria-valuenow={progress ?? 0} aria-valuemin={0} aria-valuemax={100} className="h-1.5 w-48 bg-chip"><div className="h-full bg-brand-strong transition-[width] duration-fast" style={{ width: `${progress}%` }} /></div> : null}
        {error ? <p role="alert" className="w-full text-[13px] text-danger">{error}</p> : null}
        {done ? <p role="status" className="w-full text-[13px] text-success">{done}</p> : null}
      </div>
    </form>
  );
}
