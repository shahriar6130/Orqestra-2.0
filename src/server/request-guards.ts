// Small checks shared by the public and upload endpoints.
import { timingSafeEqual } from "node:crypto";

/**
 * A body larger than `max` bytes, or one that does not say how large it is (a chunked upload), is refused before any of it is
 * read into memory. Browsers always send the length with a form upload.
 */
export function refuseBigBody(headers: Pick<Headers, "get">, max: number): { status: 411 | 413 } | null {
  const raw = headers.get("content-length");
  if (raw === null || !/^\d{1,12}$/.test(raw)) return { status: 411 };
  return Number(raw) > max ? { status: 413 } : null;
}

/** The scheduler's bearer secret, compared in constant time. Also accepts the x-cron-secret header. */
export function cronAuthorized(request: Request, secret: string): boolean {
  const supplied = request.headers.get("authorization") ?? `Bearer ${request.headers.get("x-cron-secret") ?? ""}`;
  const a = Buffer.from(supplied);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}
