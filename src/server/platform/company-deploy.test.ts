import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

describe("self-hosted company provisioning", () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), "orqestra-tenant-test-"));
    cpSync(path.join(process.cwd(), "deploy"), path.join(root, "deploy"), { recursive: true });
    cpSync(path.join(process.cwd(), "docker-compose.yml"), path.join(root, "docker-compose.yml"));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));
  const run = (...args: string[]) => spawnSync("sh", [path.join(root, "deploy/new-tenant.sh"), ...args], { encoding: "utf8" });

  it("creates an isolated company with an HTTPS candidate URL, setup key and proxy route", () => {
    const result = run("acme", "3001", "--public-url", "https://hr.example.com/");
    expect(result.status, result.stderr).toBe(0);
    const dir = path.join(root, "tenants/acme");
    const env = readFileSync(path.join(dir, ".env"), "utf8");
    expect(env).toMatch(/^APP_URL=https:\/\/hr\.example\.com$/m);
    expect(env).toMatch(/^SETUP_KEY=[0-9a-f]{48}$/m);
    expect(readFileSync(path.join(dir, "docker-compose.yml"), "utf8")).toContain('"127.0.0.1:3001:3000"');
    expect(readFileSync(path.join(dir, "Caddyfile"), "utf8")).toContain("reverse_proxy 127.0.0.1:3001");
    expect(result.stdout).toContain("https://hr.example.com/jobs");
    expect(run("acme", "3002").status).not.toBe(0);
    expect(readFileSync(path.join(dir, ".env"), "utf8")).toBe(env);
  });

  it("keeps local setup available and rejects unsafe public addresses and ports", () => {
    expect(run("local", "3002").status).toBe(0);
    expect(readFileSync(path.join(root, "tenants/local/.env"), "utf8")).toContain("APP_URL=http://localhost:3002");
    for (const url of ["http://hr.example.com", "https://hr.example.com/path", "https://user@hr.example.com", "https://127.0.0.1", "https://hr.example.com\nEVIL=1"]) {
      expect(run("invalid", "3003", "--public-url", url).status, url).not.toBe(0);
    }
    expect(run("invalid", "99999").status).not.toBe(0);
  });

  it("offers an interactive setup helper", () => {
    const output = execFileSync("sh", [path.join(root, "deploy/setup-company.sh")], { input: "demo\n3004\nhttps://jobs.example.com\nn\n", encoding: "utf8" });
    expect(output).toContain("https://jobs.example.com/jobs");
    expect(readFileSync(path.join(root, "tenants/demo/.env"), "utf8")).toContain("APP_URL=https://jobs.example.com");
  });
});
