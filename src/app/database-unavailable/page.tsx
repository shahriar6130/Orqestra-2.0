import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { databaseUrl, describeDatabaseUrl, hasSavedOfficeDatabase } from "@/server/database-config";
import { dbForWorkspace } from "@/server/db";
import { isLocalSetup } from "@/server/office-bootstrap";
import { isDatabaseUnreachable } from "@/server/org/setup";
import { forgetSavedDatabase } from "./actions";
import { ReconnectForm } from "./ReconnectForm";
import { staffEntry } from "@/lib/site-hosts";

// Issue #13: shown instead of a server error when the company database cannot be reached.
export const instant = false;

async function reachable(): Promise<boolean> {
  if (!databaseUrl()) return false;
  try { await dbForWorkspace("real").$queryRaw`SELECT 1`; return true; }
  catch (err) { if (isDatabaseUnreachable(err)) return false; throw err; }
}

export default async function DatabaseUnavailablePage() {
  await connection();
  if (!databaseUrl()) redirect("/setup");
  if (await reachable()) redirect(staffEntry());
  const local = await isLocalSetup();
  const saved = hasSavedOfficeDatabase();
  const target = describeDatabaseUrl(databaseUrl());

  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface px-6 py-14">
      <div className="w-full max-w-[520px]">
        <h1 className="font-display text-[34px] font-normal leading-tight tracking-normal text-ink">Can’t reach the company database</h1>
        <p className="mt-3 text-[15px] text-muted">
          Orqestra could not connect to {target ? <span className="font-mono text-ink">{target}</span> : "its database"}
          {saved ? ", the database saved during setup on this computer" : ""}. The server may be stopped, or the database may have been removed or renamed.
        </p>
        <Link href={staffEntry()} className="mt-5 inline-flex min-h-11 items-center rounded-control border border-line px-4 text-[15px] font-semibold text-ink hover:bg-tint">Try again</Link>

        {local ? <>
          <section aria-labelledby="reconnect" className="mt-8 border-t border-line pt-6">
            <h2 id="reconnect" className="text-[17px] font-bold text-ink">Connect to another database</h2>
            <p className="mt-1 text-[14px] text-muted">Use an existing Orqestra company database, for example after moving it to a new server.</p>
            <ReconnectForm />
          </section>
          {saved ? (
            <section aria-labelledby="forget" className="mt-8 border-t border-line pt-6">
              <h2 id="forget" className="text-[17px] font-bold text-ink">Set up again</h2>
              <p className="mt-1 text-[14px] text-muted">Forget the saved database and start company setup. No data is deleted from any database.</p>
              <form action={forgetSavedDatabase} className="mt-3">
                <button type="submit" className="inline-flex min-h-11 items-center rounded-control border border-line px-4 text-[15px] font-semibold text-ink hover:bg-tint">Forget saved database</button>
              </form>
            </section>
          ) : null}
        </> : (
          <p className="mt-8 border-t border-line pt-6 text-[14px] text-muted">Ask your administrator to check the database server and the <code className="font-mono">DATABASE_URL</code> setting.</p>
        )}
      </div>
    </main>
  );
}
