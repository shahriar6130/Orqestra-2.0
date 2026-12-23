import { connection } from "next/server";
import { getSignedInUser } from "@/server/current-user";
import { Forbidden } from "@/server/guard";
import { getOrganisation } from "@/server/org/setup";
import { pdfResponse } from "@/server/pdf";
import { getPayslip } from "@/server/salary";
import { payslipPdf } from "@/server/salary-pdf";

// Download a payslip as a PDF. getPayslip decides who may see it: the owner once paid, HR and the Super Admin always.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  const user = await getSignedInUser();
  if (!user) return Response.json({ error: "unauthorised" }, { status: 401 });
  const { id } = await params;
  let slip;
  try { slip = await getPayslip(id); } catch (e) { if (e instanceof Forbidden) return Response.json({ error: "forbidden" }, { status: 403 }); throw e; }
  if (!slip) return Response.json({ error: "not found" }, { status: 404 });
  const org = await getOrganisation(user.workspace);
  return pdfResponse(await payslipPdf(slip, org?.name ?? "Orqestra"), `Payslip-${slip.month}-${slip.person.name.split(" ")[0] ?? "staff"}.pdf`);
}
