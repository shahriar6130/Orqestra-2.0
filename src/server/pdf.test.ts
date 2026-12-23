import { describe, expect, it } from "vitest";
import { cleanMonth, cleanYear } from "./reports";
import { PDFDocument } from "pdf-lib";
import { Doc, printable } from "./pdf";

describe("pdf writer", () => {
  it("keeps Western text and replaces what the standard fonts cannot draw", () => {
    expect(printable("৳ 1,000 − ৳ 50")).toBe("BDT 1,000 - BDT 50");
    expect(printable("Rafiq ফারহান")).toBe("Rafiq ??????");
    expect(printable("“quoted” – dash")).toBe("“quoted” – dash");
  });
  it("makes a valid multi-page PDF without throwing on long tables, odd names or very long words", async () => {
    const d = await Doc.create({ title: "T", footer: "F" });
    d.letterhead("Co", "Report"); d.title("Big table", "sub");
    d.table([{ header: "Name", width: 3 }, { header: "N", width: 1, align: "right" }], Array.from({ length: 200 }, (_, i) => [`Person ${i} ফারহান ${"x".repeat(i % 7 === 0 ? 120 : 3)}`, String(i)]), { totals: true });
    d.paragraph("w".repeat(500));
    const bytes = await d.bytes();
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(3);
  });
  it("falls back to this month and year on bad input", () => {
    expect(cleanMonth("2026-13")).toBe(new Date().toISOString().slice(0, 7));
    expect(cleanMonth("2026-05")).toBe("2026-05");
    expect(cleanYear("20x6")).toBe(String(new Date().getUTCFullYear()));
  });
});
