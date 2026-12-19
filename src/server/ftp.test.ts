import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ access: vi.fn(), ensureDir: vi.fn(), uploadFrom: vi.fn(), close: vi.fn() }));
vi.mock("basic-ftp", () => ({ Client: class { access = m.access; ensureDir = m.ensureDir; uploadFrom = m.uploadFrom; close = m.close; } }));

import { checkFtpServer, uploadToFtp } from "./ftp";
import { publicFtpSettings, readFtpSettings, saveFtpSettings } from "./ftp-settings";

let dir: string;
beforeEach(() => { vi.resetAllMocks(); dir = mkdtempSync(path.join(tmpdir(), "orq-ftp-")); vi.stubEnv("STORAGE_DIR", dir); });
afterEach(() => { vi.unstubAllEnvs(); rmSync(dir, { recursive: true, force: true }); });

describe("FTP settings", () => {
  it("saves privately, never exposes the password, and starts empty", async () => {
    expect(readFtpSettings()).toBeNull();
    await saveFtpSettings({ host: "ftp.lan", port: 21, user: "me", pass: "s3cret", folder: "/exports", secure: "explicit" });
    expect(statSync(path.join(dir, ".ftp-settings.json")).mode & 0o777).toBe(0o600);
    expect(JSON.stringify(publicFtpSettings())).not.toContain("s3cret");
    expect(publicFtpSettings()).toMatchObject({ host: "ftp.lan", port: 21, user: "me", folder: "/exports", secure: "explicit", hasPassword: true });
  });

  it("rejects odd hosts, bad ports and folders that climb out", async () => {
    const ok = { host: "ftp.lan", port: 21, folder: "/", secure: "no" as const };
    await expect(saveFtpSettings({ ...ok, host: "bad host;rm" })).rejects.toThrow();
    await expect(saveFtpSettings({ ...ok, port: 70000 })).rejects.toThrow();
    await expect(saveFtpSettings({ ...ok, folder: "/../etc" })).rejects.toThrow();
  });
});

describe("FTP connection", () => {
  const s = { host: "ftp.lan", port: 21, user: "me", pass: "pw", folder: "/exports", secure: "no" as const };

  it("tests the login and the folder, then disconnects", async () => {
    const r = await checkFtpServer(s);
    expect(r).toEqual({ ok: true, detail: "Connected to ftp.lan:21 and opened /exports." });
    expect(m.access).toHaveBeenCalledWith(expect.objectContaining({ host: "ftp.lan", user: "me", password: "pw", secure: false }));
    expect(m.close).toHaveBeenCalled();
  });

  it("turns failures into plain sentences", async () => {
    m.access.mockRejectedValue(Object.assign(new Error("x"), { code: "ECONNREFUSED" }));
    expect(await checkFtpServer(s)).toEqual({ ok: false, detail: "The FTP server refused the connection. Check the host and port." });
    m.access.mockRejectedValue(new Error("530 Login incorrect"));
    expect((await checkFtpServer(s)).detail).toMatch(/user name or password/);
    expect((await checkFtpServer(null)).detail).toMatch(/No FTP server/);
  });

  it("uploads under a safe name only", async () => {
    expect((await uploadToFtp("../evil.csv", "x", s)).ok).toBe(false);
    expect(m.uploadFrom).not.toHaveBeenCalled();
    const r = await uploadToFtp("employees.csv", "a,b", s);
    expect(r.ok).toBe(true);
    expect(m.ensureDir).toHaveBeenCalledWith("/exports");
    expect(m.uploadFrom).toHaveBeenCalledWith(expect.anything(), "employees.csv");
  });
});
