"use client";
// Issues #42 and #41: the database connection lives in Settings. Switching needs a connection
// check, the new database's name typed back, and the person's password.
import { useActionState, useState } from "react";
import { changeDatabaseAction, testDatabaseAction, type DatabaseState } from "@/app/(app)/settings/database-actions";

const field = "h-11 w-full rounded-control border border-line bg-surface px-3 text-[15px] text-ink outline-none focus:border-brand";
const label = "mb-1.5 block text-[13px] font-medium text-ink";

export function DatabaseForm() {
  const [test, testAction, testing] = useActionState<DatabaseState, FormData>(testDatabaseAction, {});
  const [change, changeAction, changing] = useActionState<DatabaseState, FormData>(changeDatabaseAction, {});
  const [url, setUrl] = useState("");
  return (
    <div className="flex max-w-[640px] flex-col gap-4">
      <div>
        <label className={label} htmlFor="db-url">Database URL (local or online)</label>
        <input id="db-url" name="databaseUrl" form="db-test" required autoComplete="off" spellCheck={false} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="postgresql://user:password@host/database?sslmode=require" className={`${field} font-mono text-[14px]`} />
      </div>
      <form id="db-test" action={testAction}>
        <button type="submit" disabled={testing} className="inline-flex h-10 items-center rounded-control border border-line px-4 text-[15px] text-ink hover:bg-tint disabled:opacity-60">{testing ? "Checking…" : "Check connection"}</button>
        {test.error ? <p role="alert" className="mt-2 text-[13px] text-danger">{test.error}</p> : null}
        {test.ok ? <p role="status" className="mt-2 text-[13px] text-success">{test.ok}</p> : null}
      </form>
      {test.database ? (
        <form action={changeAction} className="flex flex-col gap-3 border-t border-line pt-4">
          <input type="hidden" name="databaseUrl" value={url} />
          <div><label className={label} htmlFor="db-name">Type the database name to confirm</label><input id="db-name" name="confirmName" required autoComplete="off" placeholder={test.database} className={field} /></div>
          <div><label className={label} htmlFor="db-pass">Your password</label><input id="db-pass" name="password" type="password" required autoComplete="current-password" className={field} /></div>
          {change.error ? <p role="alert" className="text-[13px] text-danger">{change.error}</p> : null}
          <button type="submit" disabled={changing} className="inline-flex h-11 w-fit items-center rounded-control bg-danger px-5 text-[15px] font-medium text-white hover:opacity-90 disabled:opacity-60">{changing ? "Switching…" : "Switch database and sign everyone out"}</button>
        </form>
      ) : null}
    </div>
  );
}
