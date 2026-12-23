import { connection } from "next/server";
import { toCsv } from "@/lib/csv";
import { getSignedInUser } from "@/server/current-user";
import { emit } from "@/server/events";
import { Forbidden } from "@/server/guard";
import { getOrganisation } from "@/server/org/setup";
import { pdfResponse } from "@/server/pdf";
import { buildReport, reportPdf, REPORTS, type ReportKind } from "@/server/reports";

// Download a report as CSV or PDF. HR and the Super Admin only; every download is recorded.
export async function GET(request: Request, { params }: { params: Promise<{ kind: string }> }) {
  await connection();
  const user = await getSignedInUser();
  if (!user) return Response.json({ error: "unauthorised" }, { status: 401 });
  const { kind } = await params;
  if (!(REPORTS as readonly string[]).includes(kind)) return Response.json({ error: "not found" }, { status: 404 });
  const q = new URL(request.url).searchParams;
  const format = q.get("format") === "pdf" ? "pdf" : "csv";
  let report;
  try { report = await buildReport(kind as ReportKind, { month: q.get("month"), year: q.get("year") }); }
  catch (e) { if (e instanceof Forbidden) return Response.json({ error: "forbidden" }, { status: 403 }); throw e; }
  await emit(user.id, "data.exported", "Report", kind, { format, period: report.subtitle });
  const name = `orqestra-${kind}-${report.subtitle.replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase()}`;
  if (format === "pdf") return pdfResponse(await reportPdf(report, (await getOrganisation(user.workspace))?.name ?? "Orqestra"), `${name}.pdf`);
  return new Response(`﻿${toCsv(report.csv)}`, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}.csv"`, "cache-control": "private, no-store" } });
}
