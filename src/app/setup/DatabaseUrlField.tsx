"use client";
// One field for the database: paste any PostgreSQL URL, local or online (Neon, Supabase, Railway, RDS, localhost...).
import { Eye, EyeOff } from "lucide-react";
import { useState, useTransition } from "react";
import { cleanDatabaseUrl, maskDatabaseUrl } from "@/lib/database-url";
import { checkSetupDatabase, type DatabaseCheck } from "./database-check";

const label = "mb-1.5 block text-[13px] font-medium text-ink";

export function DatabaseUrlField({ field, value, error, change }: { field: string; value: string; error?: string; change: (url: string) => void }) {
  const [shown, setShown] = useState(false);
  const [result, setResult] = useState<DatabaseCheck>({});
  const [testing, start] = useTransition();
  const tidy = () => { const c = cleanDatabaseUrl(value); if (c && c !== value.trim()) change(c); };
  const test = () => { tidy(); start(async () => setResult(await checkSetupDatabase(cleanDatabaseUrl(value) ?? value))); };

  return (
    <div className="grid gap-2 rounded-control border border-line p-4">
      <label htmlFor="databaseUrl" className={label}>Database URL</label>
      <div className="flex gap-2">
        <input id="databaseUrl" type={shown ? "text" : "password"} autoComplete="off" spellCheck={false} maxLength={4096} className={`${field} font-mono`} value={value}
          placeholder="postgresql://user:password@host/database?sslmode=require"
          aria-invalid={error ? true : undefined} aria-describedby="databaseUrl-hint"
          onChange={(e) => { setResult({}); change(e.target.value); }} onBlur={tidy} />
        <button type="button" onClick={() => setShown((s) => !s)} aria-label={shown ? "Hide the URL" : "Show the URL"} className="grid h-11 w-11 shrink-0 place-items-center rounded-control border border-line text-ink hover:bg-tint">{shown ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}</button>
        <button type="button" onClick={test} disabled={testing || !value.trim()} className="h-11 shrink-0 rounded-control border border-line px-4 text-[15px] text-ink hover:bg-tint disabled:opacity-60">{testing ? "Testing…" : "Test"}</button>
      </div>
      <p id="databaseUrl-hint" className="break-all font-mono text-[12px] text-muted">{value ? maskDatabaseUrl(value) : "Paste the connection string from Neon, Supabase or any PostgreSQL. A local one looks like postgresql://postgres@localhost:5432/orqestra."}</p>
      {result.ok ? <p role="status" className="text-[13px] text-success">{result.ok}</p> : null}
      {result.error ? <p role="alert" className="text-[13px] text-danger">{result.error}</p> : null}
      {error ? <p role="alert" className="text-[13px] text-danger">{error}</p> : null}
      <p className="text-[12px] text-muted">The database must already exist and be empty. Orqestra creates its tables when you finish setup. Online databases are connected securely (SSL) automatically.</p>
    </div>
  );
}
