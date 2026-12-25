// A .docx is a zip. A "zip bomb" is a tiny file that unpacks to gigabytes. The unpacked size is written in the zip's own
// index, so it is checked before anything is unpacked.
const MAX_UNPACKED = 50 * 1024 * 1024;
const MAX_ENTRIES = 1000;

export function zipLooksSafe(bytes: Uint8Array): boolean {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // The end-of-central-directory record is within the last 64 KB + 22 bytes.
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i -= 1) {
    if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return false;
  const entries = v.getUint16(eocd + 10, true);
  let at = v.getUint32(eocd + 16, true);
  if (entries > MAX_ENTRIES || entries === 0xffff || at === 0xffffffff) return false; // zip64 is not used by Word
  let total = 0;
  for (let n = 0; n < entries; n += 1) {
    if (at + 46 > bytes.length || v.getUint32(at, true) !== 0x02014b50) return false;
    total += v.getUint32(at + 24, true);
    if (total > MAX_UNPACKED) return false;
    at += 46 + v.getUint16(at + 28, true) + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return true;
}
