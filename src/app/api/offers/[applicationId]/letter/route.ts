import { connection } from "next/server";
import { getCandidate } from "@/server/hiring/candidate-auth";
import { letterData, offerLetterPdf } from "@/server/hiring/offer-letter";
import { getSignedInUser } from "@/server/current-user";
import { db } from "@/server/db";
import { pdfResponse } from "@/server/pdf";

// The offer letter as a PDF. HR and the Super Admin can open it at any time (to check it before sending);
// a candidate only their own letter, and only once it has been sent.
export async function GET(_request: Request, { params }: { params: Promise<{ applicationId: string }> }) {
  await connection();
  const { applicationId } = await params;
  const staff = await getSignedInUser();
  let allowed = Boolean(staff && (staff.role === "ADMIN" || staff.role === "SUPER_ADMIN"));
  if (!allowed) {
    const me = await getCandidate();
    if (me) allowed = Boolean(await db.application.findFirst({ where: { id: applicationId, candidateId: me.id, offer: { state: { in: ["SENT", "ACCEPTED", "DECLINED"] } } }, select: { id: true } }));
  }
  if (!allowed) return Response.json({ error: "not found" }, { status: 404 });
  const d = await letterData(applicationId);
  if (!d) return Response.json({ error: "not found" }, { status: 404 });
  return pdfResponse(await offerLetterPdf(d), `Offer-${d.jobTitle.replace(/\s+/g, "-")}.pdf`);
}
