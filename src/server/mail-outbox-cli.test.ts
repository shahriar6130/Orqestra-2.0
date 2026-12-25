import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";

it("runs the outbox command with isolated storage and prints the requested messages", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "orqestra-outbox-cli-"));
  const run = (...args: string[]) => execFileSync("npm", ["run", "--silent", "mail:outbox", ...args], {
    cwd: process.cwd(), encoding: "utf8", timeout: 20_000,
    env: { ...process.env, STORAGE_DIR: dir, STORAGE_DRIVER: "local", DEMO_ENABLED: "0" },
  });
  try {
    expect(run()).toContain("The local outbox is empty.");
    mkdirSync(path.join(dir, "outbox"));
    for (const [id, subject] of [["100-old", "Older fixture"], ["200-new", "Newest fixture"]]) {
      writeFileSync(path.join(dir, "outbox", `${id}.json`), JSON.stringify({ to: "fixture@test.invalid", subject, text: "Synthetic message", at: "2026-01-01T00:00:00Z" }));
    }
    const output = run("--", "1");
    expect(output).toContain("Newest fixture");
    expect(output).toContain("Synthetic message");
    expect(output).not.toContain("Older fixture");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 30_000);
