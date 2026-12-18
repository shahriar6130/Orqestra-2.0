import { connection } from "next/server";
import { readStored } from "@/server/storage";
import { getOrganisation } from "@/server/org/setup";
import { MIME_FOR, sniffLogo } from "@/lib/setup-schema";

// The company logo, served only to signed-in pages (sign-in arrives in Phase 1).
export async function GET() {
  await connection();
  const org = await getOrganisation();
  if (!org?.logoPath) return new Response("Not found", { status: 404 });
  const bytes = await readStored(org.logoPath);
  const kind = sniffLogo(bytes);
  if (!kind) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(bytes), {
    headers: { "content-type": MIME_FOR[kind], "cache-control": "private, no-cache" },
  });
}
