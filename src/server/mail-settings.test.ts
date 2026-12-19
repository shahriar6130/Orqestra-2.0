import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendMail, checkMailServer } from "./mail";
import { activeTransport, listOutbox, publicMailSettings, readMailSettings, saveMailSettings, writeOutbox } from "./mail-settings";

let dir: string;
beforeEach(() => { dir = mkdtempSync(path.join(tmpdir(), "orq-mail-")); vi.stubEnv("STORAGE_DIR", dir); vi.stubEnv("SMTP_URL", ""); });
afterEach(() => { vi.unstubAllEnvs(); rmSync(dir, { recursive: true, force: true }); });

describe("mail settings (issues #54, #32)", () => {
  it("defaults to the local outbox", () => {
    expect(readMailSettings()).toEqual({ mode: "outbox" });
    expect(activeTransport().kind).toBe("outbox");
  });

  it("saves SMTP settings privately and never exposes the password", async () => {
    await saveMailSettings({ mode: "smtp", smtp: { host: "localhost", port: 1025, secure: false, user: "me", pass: "s3cret" } });
    expect(statSync(path.join(dir, ".mail-settings.json")).mode & 0o777).toBe(0o600);
    expect(JSON.stringify(publicMailSettings())).not.toContain("s3cret");
    expect(publicMailSettings().smtp).toMatchObject({ host: "localhost", port: 1025, hasPassword: true });
    expect(activeTransport()).toEqual({ kind: "smtp", options: { host: "localhost", port: 1025, secure: false, auth: { user: "me", pass: "s3cret" } } });
  });

  it("rejects hosts with odd characters and bad ports", async () => {
    await expect(saveMailSettings({ mode: "smtp", smtp: { host: "bad host;rm", port: 25, secure: false } })).rejects.toThrow();
    await expect(saveMailSettings({ mode: "smtp", smtp: { host: "mail.lan", port: 70000, secure: false } })).rejects.toThrow();
  });

  it("SMTP_URL in the environment wins over saved settings", async () => {
    await saveMailSettings({ mode: "outbox" });
    vi.stubEnv("SMTP_URL", "smtp://mail.test:25");
    expect(activeTransport()).toEqual({ kind: "smtp", options: "smtp://mail.test:25" });
  });

  it("stores outbox messages privately, newest first", async () => {
    const first = await writeOutbox("a@x.test", "One", "link-1");
    await writeOutbox("b@x.test", "Two", "link-2");
    const list = await listOutbox();
    expect(list.map((m) => m.subject)).toEqual(["Two", "One"]);
    expect(readFileSync(path.join(dir, "outbox", `${first}.json`), "utf8")).toContain("link-1");
    expect(statSync(path.join(dir, "outbox", `${first}.json`)).mode & 0o777).toBe(0o600);
  });

  it("sendMail keeps links only when asked, and reports no mail server", async () => {
    expect(await sendMail("a@x.test", "Hi", "body")).toEqual({ sent: false, reason: "No mail server is configured." });
    expect(await listOutbox()).toHaveLength(0);
    expect(await sendMail("a@x.test", "Reset", "link", { outbox: true })).toEqual({ sent: false, reason: "No mail server is configured.", stored: true });
    expect(await listOutbox()).toHaveLength(1);
  });

  it("checks that the outbox works, and explains a refused connection", async () => {
    expect((await checkMailServer()).ok).toBe(true);
    await saveMailSettings({ mode: "smtp", smtp: { host: "127.0.0.1", port: 1, secure: false } });
    const r = await checkMailServer();
    expect(r.ok).toBe(false);
    expect(r.detail).toMatch(/Nothing is listening/);
  });
});
