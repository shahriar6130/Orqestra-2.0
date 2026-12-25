// A tiny per-process memory for things that are read on nearly every page and almost never change (the work policy,
// holidays, the session check). When the database is far away every question costs a quarter of a second or more, so
// asking it again on every click makes the app feel slow. Each entry lives a few seconds, and writers clear what they change.
type Entry = { at: number; value: unknown };
const store = (): Map<string, Entry> => ((globalThis as { __orqMemo?: Map<string, Entry> }).__orqMemo ??= new Map());

export async function remember<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = store().get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  const value = await load();
  const s = store();
  if (s.size > 500) s.clear(); // never grows without bound
  s.set(key, { at: Date.now(), value });
  return value;
}

/** Forgets every entry whose key starts with the prefix (or everything when called with no prefix). */
export function forget(prefix = ""): void {
  const s = store();
  for (const k of [...s.keys()]) if (k.startsWith(prefix)) s.delete(k);
}
