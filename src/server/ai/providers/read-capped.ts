// A model's reply is read up to a fixed size, so a hostile or broken service cannot fill the server's memory.
export const MAX_REPLY_BYTES = 2 * 1024 * 1024;

export async function readCapped(res: Response, max = MAX_REPLY_BYTES): Promise<string> {
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > max) throw new Error("provider reply too large");
  if (!res.body) return res.text();
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) { await reader.cancel(); throw new Error("provider reply too large"); }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
