// A small PDF writer for payslips, offer letters and reports. Plain text in the built-in Helvetica fonts, tables, page
// breaks and a footer. Those fonts only hold Western letters, so anything else (for example Bengali) prints as "?".
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

const PAGE = { w: 595.28, h: 841.89 }; // A4
const M = { x: 48, top: 56, bottom: 56 };
const INK = rgb(0.1, 0.12, 0.18);
const MUTED = rgb(0.4, 0.43, 0.5);
const LINE = rgb(0.82, 0.85, 0.9);
const BRAND = rgb(0.13, 0.29, 0.5);
const EXTRA = new Set("’‘“”–—•…€™".split(""));

/** Keeps what the standard fonts can draw; replaces the rest. */
export const printable = (text: string): string =>
  [...String(text).replace(/৳ ?/g, "BDT ").replace(/−/g, "-").replace(/[\r\t]/g, " ")].map((c) => (c === "\n" || (c.codePointAt(0)! >= 32 && c.codePointAt(0)! <= 255) || EXTRA.has(c) ? c : "?")).join("");

export type Align = "left" | "right";
export type Col = { header: string; width: number; align?: Align };

export class Doc {
  private constructor(private pdf: PDFDocument, private font: PDFFont, private bold: PDFFont, private footer: string) { this.page = pdf.addPage([PAGE.w, PAGE.h]); this.y = PAGE.h - M.top; }
  private page: PDFPage;
  private y: number;
  static async create(opts: { title: string; footer: string }): Promise<Doc> {
    const pdf = await PDFDocument.create();
    pdf.setTitle(printable(opts.title)); pdf.setCreator("Orqestra"); pdf.setProducer("Orqestra");
    return new Doc(pdf, await pdf.embedFont(StandardFonts.Helvetica), await pdf.embedFont(StandardFonts.HelveticaBold), printable(opts.footer));
  }
  private get width() { return PAGE.w - M.x * 2; }
  private room(h: number) { if (this.y - h < M.bottom) { this.page = this.pdf.addPage([PAGE.w, PAGE.h]); this.y = PAGE.h - M.top; } }
  private wrap(text: string, font: PDFFont, size: number, width: number): string[] {
    const out: string[] = [];
    for (const para of printable(text).split("\n")) {
      let line = "";
      for (const word of para.split(" ")) {
        const next = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(next, size) <= width) { line = next; continue; }
        if (line) out.push(line);
        let w = word;
        while (font.widthOfTextAtSize(w, size) > width && w.length > 1) { let n = w.length - 1; while (n > 1 && font.widthOfTextAtSize(w.slice(0, n), size) > width) n--; out.push(w.slice(0, n)); w = w.slice(n); }
        line = w;
      }
      out.push(line);
    }
    return out;
  }
  /** The letterhead: the company on the left, a label on the right, a rule under it. */
  letterhead(company: string, label: string) {
    this.page.drawText(printable(company), { x: M.x, y: this.y - 14, size: 18, font: this.bold, color: BRAND });
    const l = printable(label); this.page.drawText(l, { x: PAGE.w - M.x - this.font.widthOfTextAtSize(l, 10), y: this.y - 12, size: 10, font: this.font, color: MUTED });
    this.y -= 30; this.page.drawLine({ start: { x: M.x, y: this.y }, end: { x: PAGE.w - M.x, y: this.y }, thickness: 1, color: LINE }); this.y -= 22;
  }
  title(text: string, sub?: string) {
    this.room(50); this.page.drawText(printable(text), { x: M.x, y: this.y - 18, size: 22, font: this.bold, color: INK }); this.y -= 28;
    if (sub) { this.page.drawText(printable(sub), { x: M.x, y: this.y - 10, size: 11, font: this.font, color: MUTED }); this.y -= 20; }
    this.y -= 8;
  }
  heading(text: string) { this.room(34); this.y -= 8; this.page.drawText(printable(text), { x: M.x, y: this.y - 12, size: 12.5, font: this.bold, color: INK }); this.y -= 22; }
  paragraph(text: string, o: { size?: number; muted?: boolean; bold?: boolean } = {}) {
    const size = o.size ?? 10.5; const f = o.bold ? this.bold : this.font;
    for (const line of this.wrap(text, f, size, this.width)) { this.room(size + 5); this.page.drawText(line, { x: M.x, y: this.y - size, size, font: f, color: o.muted ? MUTED : INK }); this.y -= size + 5; }
    this.y -= 4;
  }
  /** Label and value pairs, label muted on the left. */
  pairs(rows: [string, string][], o: { labelWidth?: number } = {}) {
    const lw = o.labelWidth ?? 170;
    for (const [k, v] of rows) {
      const lines = this.wrap(v, this.font, 10.5, this.width - lw);
      this.room(lines.length * 15 + 2);
      this.page.drawText(printable(k), { x: M.x, y: this.y - 10.5, size: 10.5, font: this.font, color: MUTED });
      for (const line of lines) { this.page.drawText(line, { x: M.x + lw, y: this.y - 10.5, size: 10.5, font: this.font, color: INK }); this.y -= 15; }
    }
    this.y -= 6;
  }
  table(cols: Col[], rows: string[][], o: { totals?: boolean } = {}) {
    const scale = this.width / cols.reduce((s, c) => s + c.width, 0);
    const xs: number[] = []; let x = M.x; for (const c of cols) { xs.push(x); x += c.width * scale; }
    const cell = (page: PDFPage, text: string, i: number, y: number, f: PDFFont) => {
      const w = cols[i]!.width * scale - 8; let t = printable(text).replace(/\n/g, " ");
      while (t.length > 1 && f.widthOfTextAtSize(t, 9.5) > w) t = t.slice(0, -1);
      if (t !== printable(text).replace(/\n/g, " ") && t.length > 1) t = `${t.slice(0, -1)}…`;
      const tw = f.widthOfTextAtSize(t, 9.5);
      page.drawText(t, { x: cols[i]!.align === "right" ? xs[i]! + cols[i]!.width * scale - 4 - tw : xs[i]! + 2, y, size: 9.5, font: f, color: INK });
    };
    const head = () => { this.room(40); cols.forEach((c, i) => { const h = printable(c.header); const tw = this.bold.widthOfTextAtSize(h, 9); this.page.drawText(h, { x: c.align === "right" ? xs[i]! + c.width * scale - 4 - tw : xs[i]! + 2, y: this.y - 10, size: 9, font: this.bold, color: MUTED }); }); this.y -= 16; this.page.drawLine({ start: { x: M.x, y: this.y }, end: { x: PAGE.w - M.x, y: this.y }, thickness: 0.8, color: LINE }); this.y -= 4; };
    head();
    rows.forEach((r, ri) => {
      if (this.y - 18 < M.bottom) { this.room(9999); head(); }
      const last = o.totals && ri === rows.length - 1;
      if (last) { this.page.drawLine({ start: { x: M.x, y: this.y }, end: { x: PAGE.w - M.x, y: this.y }, thickness: 0.8, color: LINE }); }
      r.forEach((t, i) => cell(this.page, t, i, this.y - 13, last ? this.bold : this.font));
      this.y -= 18;
    });
    this.y -= 8;
  }
  gap(h = 12) { this.y -= h; }
  /** Space for a signature line with a caption. */
  signature(label: string, width = 220) { this.room(60); this.y -= 34; this.page.drawLine({ start: { x: M.x, y: this.y }, end: { x: M.x + width, y: this.y }, thickness: 0.8, color: MUTED }); this.page.drawText(printable(label), { x: M.x, y: this.y - 13, size: 9.5, font: this.font, color: MUTED }); this.y -= 24; }
  async bytes(): Promise<Uint8Array> {
    const pages = this.pdf.getPages();
    pages.forEach((p, i) => { const t = `${this.footer}   Page ${i + 1} of ${pages.length}`; p.drawText(t, { x: M.x, y: 28, size: 8.5, font: this.font, color: MUTED }); });
    return this.pdf.save();
  }
}

export const pdfResponse = (bytes: Uint8Array, filename: string) => new Response(Buffer.from(bytes), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${filename.replace(/[^\w.\- ]/g, "_")}"`, "cache-control": "private, no-store" } });
