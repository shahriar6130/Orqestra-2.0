"use client";
// Set up an FTP server, test it, and send the employee export to it.
import { useActionState, useState, useTransition } from "react";
import { saveFtpAction, testFtpAction, uploadEmployeesAction, type FtpFormState } from "@/app/(app)/settings/ftp-actions";

const field = "h-11 w-full rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand";
const label = "mb-1.5 block text-[13px] font-medium text-ink";
const secondary = "inline-flex h-10 items-center rounded-control border border-line px-4 text-[15px] text-ink hover:bg-tint disabled:opacity-60";

export type FtpFormProps = { settings: { host: string; port: number; user: string; folder: string; secure: "no" | "explicit" | "implicit"; hasPassword: boolean } | null };

export function FtpServerForm({ settings }: FtpFormProps) {
  const [state, action, pending] = useActionState<FtpFormState, FormData>(saveFtpAction, {});
  const [result, setResult] = useState<FtpFormState>({});
  const [busy, start] = useTransition();
  const run = (fn: () => Promise<FtpFormState>) => start(async () => setResult(await fn()));
  const [secure, setSecure] = useState(settings?.secure ?? "no");

  return (
    <form action={action} className="grid max-w-[640px] gap-4 sm:grid-cols-2">
      <div><label className={label} htmlFor="ftpHost">Host</label><input id="ftpHost" name="host" required defaultValue={settings?.host ?? ""} placeholder="ftp.yourcompany.com" className={field} /></div>
      <div><label className={label} htmlFor="ftpPort">Port</label><input id="ftpPort" name="port" type="number" required min={1} max={65535} defaultValue={settings?.port ?? (secure === "implicit" ? 990 : 21)} className={field} /></div>
      <div><label className={label} htmlFor="ftpUser">User</label><input id="ftpUser" name="user" autoComplete="off" defaultValue={settings?.user ?? ""} className={field} /></div>
      <div><label className={label} htmlFor="ftpPass">Password {settings?.hasPassword ? "(saved; leave empty to keep)" : ""}</label><input id="ftpPass" name="ftpPassword" type="password" autoComplete="new-password" className={field} /></div>
      <div><label className={label} htmlFor="ftpFolder">Folder</label><input id="ftpFolder" name="folder" defaultValue={settings?.folder ?? "/"} placeholder="/exports" className={field} /></div>
      <div>
        <label className={label} htmlFor="ftpSecure">Encryption</label>
        <select id="ftpSecure" name="secure" value={secure} onChange={(e) => setSecure(e.target.value as typeof secure)} className={field}>
          <option value="no">None (plain FTP)</option><option value="explicit">FTPS, explicit (port 21)</option><option value="implicit">FTPS, implicit (port 990)</option>
        </select>
      </div>
      <div className="sm:col-span-2"><label className={label} htmlFor="ftpConfirm">Your password (to confirm)</label><input id="ftpConfirm" name="password" type="password" autoComplete="current-password" className={field} /></div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button type="submit" disabled={pending} className="inline-flex h-11 items-center rounded-control bg-action px-5 text-[15px] font-medium text-on-action hover:bg-action-hover disabled:bg-chip disabled:text-muted">{pending ? "Saving…" : "Save FTP server"}</button>
        <button type="button" disabled={busy || !settings} onClick={() => run(testFtpAction)} className={secondary}>Test connection</button>
        <button type="button" disabled={busy || !settings} onClick={() => run(uploadEmployeesAction)} className={secondary}>Upload employee list now</button>
      </div>
      {state.error ? <p role="alert" className="text-[13px] text-danger sm:col-span-2">{state.error}</p> : null}
      {state.ok ? <p role="status" className="text-[13px] text-success sm:col-span-2">{state.ok}</p> : null}
      {result.error ? <p role="alert" className="text-[13px] text-danger sm:col-span-2">{result.error}</p> : null}
      {result.ok ? <p role="status" className="text-[13px] text-success sm:col-span-2">{result.ok}</p> : null}
    </form>
  );
}
