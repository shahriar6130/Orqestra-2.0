// Turns a job description typed as plain text into blocks: paragraphs, short headings and bullet lists.
export type JobBlock = { kind: "p"; text: string } | { kind: "h"; text: string } | { kind: "ul"; items: string[] };

const bullet = /^\s*(?:[-*•])\s+(.*)$/;

export function jobBlocks(text: string): JobBlock[] {
  const blocks: JobBlock[] = [];
  for (const chunk of text.replace(/\r/g, "").split(/\n\s*\n/)) {
    const lines = chunk.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim());
    let i = 0;
    while (i < lines.length) {
      const m = bullet.exec(lines[i]);
      if (m) {
        const items: string[] = [];
        while (i < lines.length && bullet.test(lines[i])) { items.push(bullet.exec(lines[i])![1].trim()); i++; }
        blocks.push({ kind: "ul", items });
      } else {
        const line = lines[i].trim();
        const next = lines[i + 1];
        const short = line.length <= 48 && !/[.!?;,]$/.test(line);
        const heading = short && (next !== undefined || (lines.length === 1 && /^[A-Z]/.test(line) && line.split(" ").length <= 6)); // a short line above more text, or alone
        blocks.push(heading ? { kind: "h", text: line.replace(/:$/, "") } : { kind: "p", text: line });
        i++;
      }
    }
  }
  return blocks;
}

/** Minutes a written or spoken interview of this many questions takes. */
export const interviewMinutes = (questions: number): number => Math.max(10, questions * 4);
