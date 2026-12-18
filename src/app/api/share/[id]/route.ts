import { Readable } from "node:stream";
import { connection } from "next/server";
import { Forbidden } from "@/server/guard";
import { FtpUnavailable } from "@/server/ftp";
import { openSharedFile } from "@/server/file-share";

// Download a shared file. Only the sender and the people it was shared with get it.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  try {
    const file = await openSharedFile(id);
    if (!file) return new Response("Not found", { status: 404 });
    return new Response(Readable.toWeb(file.stream) as ReadableStream, {
      headers: {
        "content-type": "application/octet-stream",
        "content-length": String(file.size),
        "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
        "x-content-type-options": "nosniff",
        "cache-control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof Forbidden) return new Response("Not found", { status: 404 });
    if (error instanceof FtpUnavailable) return new Response("The file could not be fetched from the FTP server.", { status: 502 });
    throw error;
  }
}
