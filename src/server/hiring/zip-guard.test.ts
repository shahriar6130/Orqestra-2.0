import { describe, expect, it } from "vitest";
import { zipLooksSafe } from "./zip-guard";

// Builds the smallest zip index: one central-directory entry with a chosen unpacked size, then the end record.
function fakeZip(unpacked: number, entries = 1): Uint8Array {
  const entry = new Uint8Array(46);
  const e = new DataView(entry.buffer);
  e.setUint32(0, 0x02014b50, true);
  e.setUint32(24, unpacked, true);
  const end = new Uint8Array(22);
  const d = new DataView(end.buffer);
  d.setUint32(0, 0x06054b50, true);
  d.setUint16(10, entries, true);
  d.setUint32(12, 46 * entries, true);
  d.setUint32(16, 0, true);
  const all = new Uint8Array(46 * entries + 22);
  for (let i = 0; i < entries; i += 1) all.set(entry, 46 * i);
  all.set(end, 46 * entries);
  return all;
}

describe("zipLooksSafe", () => {
  it("accepts an ordinary document", () => expect(zipLooksSafe(fakeZip(200_000))).toBe(true));
  it("refuses one that unpacks to hundreds of megabytes", () => expect(zipLooksSafe(fakeZip(900_000_000))).toBe(false));
  it("refuses a file with no zip index", () => expect(zipLooksSafe(new Uint8Array(100))).toBe(false));
  it("refuses far too many entries", () => expect(zipLooksSafe(fakeZip(10, 1200))).toBe(false));
});
