// Pure rules for sharing files between people.
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const NOTE_MAX = 500;
export const MAX_RECIPIENTS = 50;
export const UPLOADS_PER_10_MIN = 20;

/** A safe display and storage name: no folders, no control characters, bounded length. */
export function safeFileName(raw: unknown): string {
  const base = String(typeof raw === "string" ? raw : "").replace(/\\/g, "/").split("/").pop() ?? "";
  const cleaned = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "").replace(/\s+/g, " ").trim().replace(/^\.+/, "");
  if (!cleaned) return "file";
  if (cleaned.length <= 120) return cleaned;
  const dot = cleaned.lastIndexOf(".");
  const ext = dot > 0 && cleaned.length - dot <= 12 ? cleaned.slice(dot) : "";
  return cleaned.slice(0, 120 - ext.length) + ext;
}

/** The name on the FTP server: the record's id keeps two files with the same name apart. */
export const storedFileName = (id: string, name: string): string => `${id}-${name.replace(/[^\w.-]+/g, "_").slice(0, 100)}`;

export function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

export function cleanShare(input: { size: number; to: unknown; note: unknown }, selfId: string): { ok: true; to: string[]; note: string | null } | { ok: false; error: string } {
  if (!Number.isFinite(input.size) || input.size <= 0) return { ok: false, error: "Choose a file to share." };
  if (input.size > MAX_FILE_BYTES) return { ok: false, error: `Files can be up to ${humanSize(MAX_FILE_BYTES)}.` };
  const to = [...new Set((Array.isArray(input.to) ? input.to : []).filter((x): x is string => typeof x === "string" && x.trim() !== "").map((x) => x.trim()))].filter((id) => id !== selfId);
  if (to.length === 0) return { ok: false, error: "Choose who to share it with." };
  if (to.length > MAX_RECIPIENTS) return { ok: false, error: `Share with at most ${MAX_RECIPIENTS} people at once.` };
  const note = typeof input.note === "string" ? input.note.trim() : "";
  if (note.length > NOTE_MAX) return { ok: false, error: `Keep the note under ${NOTE_MAX} characters.` };
  return { ok: true, to, note: note || null };
}
