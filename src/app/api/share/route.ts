import { connection } from "next/server";
import { MAX_FILE_BYTES } from "@/lib/file-share";
import { refuseBigBody } from "@/server/request-guards";
import { Forbidden } from "@/server/guard";
import { shareFile, ShareError } from "@/server/file-share";

// Upload a file to share: multipart with `file`, one `to` per person, and an optional `note`.
export async function POST(request: Request) {
  await connection();
  if (refuseBigBody(request.headers, MAX_FILE_BYTES + 1024 * 1024)) return Response.json({ error: "That file is too large to share." }, { status: 413 });
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return Response.json({ error: "Choose a file to share." }, { status: 400 });
    const id = await shareFile({ name: file.name, mime: file.type, bytes: Buffer.from(await file.arrayBuffer()), to: form.getAll("to"), note: form.get("note") });
    return Response.json({ id });
  } catch (error) {
    if (error instanceof ShareError) return Response.json({ error: error.message }, { status: 400 });
    if (error instanceof Forbidden) return Response.json({ error: "Sign in again to share files." }, { status: 401 });
    throw error;
  }
}
