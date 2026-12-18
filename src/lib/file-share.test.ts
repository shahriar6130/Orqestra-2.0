import { describe, expect, it } from "vitest";
import { cleanShare, humanSize, MAX_FILE_BYTES, safeFileName, storedFileName } from "./file-share";

describe("file share rules", () => {
  it("keeps only a safe file name", () => {
    expect(safeFileName("../../etc/passwd")).toBe("passwd");
    expect(safeFileName("C:\\Users\\me\\Q4 report.pdf")).toBe("Q4 report.pdf");
    expect(safeFileName("a\u0000b<c>.txt")).toBe("abc.txt");
    expect(safeFileName("...hidden")).toBe("hidden");
    expect(safeFileName("")).toBe("file");
    expect(safeFileName(undefined)).toBe("file");
    const long = safeFileName(`${"x".repeat(300)}.xlsx`);
    expect(long.length).toBe(120);
    expect(long.endsWith(".xlsx")).toBe(true);
  });

  it("stores under the id so equal names never collide, with a plain-ASCII name", () => {
    expect(storedFileName("abc", "Q4 report (final).pdf")).toBe("abc-Q4_report_final_.pdf");
    expect(storedFileName("abc", "x.pdf")).not.toBe(storedFileName("abd", "x.pdf"));
  });

  it("formats sizes", () => {
    expect(humanSize(512)).toBe("512 B");
    expect(humanSize(1536)).toBe("1.5 KB");
    expect(humanSize(5 * 1024 * 1024)).toBe("5.0 MB");
    expect(humanSize(24 * 1024 * 1024)).toBe("24 MB");
  });

  it("needs a file, a size within the limit, and someone to share with", () => {
    expect(cleanShare({ size: 0, to: ["a"], note: "" }, "me")).toMatchObject({ ok: false });
    expect(cleanShare({ size: MAX_FILE_BYTES + 1, to: ["a"], note: "" }, "me")).toEqual({ ok: false, error: "Files can be up to 25 MB." });
    expect(cleanShare({ size: 10, to: [], note: "" }, "me")).toEqual({ ok: false, error: "Choose who to share it with." });
    expect(cleanShare({ size: 10, to: ["me"], note: "" }, "me").ok).toBe(false);
    expect(cleanShare({ size: 10, to: ["a", "a", "b"], note: "  hi " }, "me")).toEqual({ ok: true, to: ["a", "b"], note: "hi" });
    expect(cleanShare({ size: 10, to: ["a"], note: "n".repeat(501) }, "me").ok).toBe(false);
  });
});
