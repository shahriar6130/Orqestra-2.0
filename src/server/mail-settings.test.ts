import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkEmailService, sendMail } from "./mail";
import { activeTransport, listOutbox, parseSender, publicMailSettings, readMailSettings, saveMailSettings, writeOutbox } from "./mail-settings";

let dir: string;
const fetchMock = vi.fn();
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "orq-mail-"));
  vi.stubEnv("STORAGE_DIR", dir); vi.stubEnv("BREVO_API_KEY", ""); vi.stubEnv("DEMO_SITE", ""); vi.stubEnv("MAIL_FROM", "");
  fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); rmSync(dir, { recursive: true, force: true }); });

const reply = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const KEY = "xkeysib-test-key-1234567890";

describe("email settings", () => {
  it("defaults to the local outbox", () => {
    expect(readMailSettings()).toEqual({ mode: "outbox" });
    expect(activeTransport().kind).toBe("outbox");
  });

  it("saves the Brevo key privately and never exposes it", async () => {
    await saveMailSettings({ mode: "brevo", from: "Orqestra <hr@acme.test>", brevo: { apiKey: KEY } });
    expect(statSync(path.join(dir, ".mail-settings.json")).mode & 0o777).toBe(0o600);
    expect(JSON.stringify(publicMailSettings())).not.toContain(KEY);
    expect(publicMailSettings()).toEqual({ mode: "brevo", from: "Orqestra <hr@acme.test>", hasKey: true });
    expect(activeTransport()).toEqual({ kind: "brevo", apiKey: KEY });
  });

  it("rejects a missing or tiny key", async () => {
    await expect(saveMailSettings({ mode: "brevo", brevo: { apiKey: "x" } })).rejects.toThrow();
  });

  it("ignores a file saved by the old SMTP version and falls back to the outbox", () => {
    writeFileSync(path.join(dir, ".mail-settings.json"), JSON.stringify({ mode: "smtp", smtp: { host: "mail.lan", port: 25, secure: false, pass: "old" } }));
    expect(readMailSettings()).toEqual({ mode: "outbox" });
    expect(activeTransport().kind).toBe("outbox");
  });

  it("BREVO_API_KEY in the environment wins over saved settings", async () => {
    await saveMailSettings({ mode: "outbox" });
    vi.stubEnv("BREVO_API_KEY", " env-key-1234567890 ");
    expect(activeTransport()).toEqual({ kind: "brevo", apiKey: "env-key-1234567890" });
  });

  it("the demo never sends: it wins over everything", async () => {
    vi.stubEnv("BREVO_API_KEY", KEY); vi.stubEnv("DEMO_SITE", "1");
    expect(activeTransport()).toEqual({ kind: "demo" });
  });

  it("stores outbox messages privately, newest first", async () => {
    const first = await writeOutbox("a@x.test", "One", "link-1");
    await writeOutbox("b@x.test", "Two", "link-2");
    expect((await listOutbox()).map((m) => m.subject)).toEqual(["Two", "One"]);
    expect(readFileSync(path.join(dir, "outbox", `${first}.json`), "utf8")).toContain("link-1");
    expect(statSync(path.join(dir, "outbox", `${first}.json`)).mode & 0o777).toBe(0o600);
  });
});

describe("parseSender", () => {
  it("reads a name and address, or a bare address", () => {
    expect(parseSender("Orqestra <hr@acme.test>")).toEqual({ name: "Orqestra", email: "hr@acme.test" });
    expect(parseSender('"Acme HR" <hr@acme.test>')).toEqual({ name: "Acme HR", email: "hr@acme.test" });
    expect(parseSender("hr@acme.test")).toEqual({ email: "hr@acme.test" });
  });
  it("refuses anything else", () => {
    expect(parseSender("not an address")).toBeNull();
    expect(parseSender("Name <nope>")).toBeNull();
  });
});

describe("sendMail", () => {
  it("without an email service keeps link messages only when asked, and says so", async () => {
    expect(await sendMail("a@x.test", "Hi", "body")).toEqual({ sent: false, reason: "No email service is set up." });
    expect(await listOutbox()).toHaveLength(0);
    expect(await sendMail("a@x.test", "Reset", "link", { outbox: true })).toEqual({ sent: false, reason: "No email service is set up.", stored: true });
    expect(await listOutbox()).toHaveLength(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("in the demo keeps every message, sends nothing and reports it sent", async () => {
    vi.stubEnv("DEMO_SITE", "1"); vi.stubEnv("BREVO_API_KEY", KEY);
    expect(await sendMail("a@x.test", "Welcome", "Open https://orq.test/jobs/verify?token=abc")).toEqual({ sent: true, stored: true });
    expect((await listOutbox())[0]).toMatchObject({ to: "a@x.test", subject: "Welcome" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts to the Brevo API with the key in a header and the message in the body", async () => {
    await saveMailSettings({ mode: "brevo", from: "Orqestra <hr@acme.test>", brevo: { apiKey: KEY } });
    fetchMock.mockResolvedValue(reply(201, { messageId: "<1@brevo>" }));
    expect(await sendMail("cand@x.test", "Interview", "See you")).toEqual({ sent: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(init.method).toBe("POST");
    expect(init.headers["api-key"]).toBe(KEY);
    expect(JSON.parse(init.body)).toEqual({ sender: { name: "Orqestra", email: "hr@acme.test" }, to: [{ email: "cand@x.test" }], subject: "Interview", textContent: "See you" });
  });

  it("MAIL_FROM overrides the saved sender", async () => {
    vi.stubEnv("BREVO_API_KEY", KEY); vi.stubEnv("MAIL_FROM", "Jobs <jobs@acme.test>");
    fetchMock.mockResolvedValue(reply(201));
    await sendMail("c@x.test", "S", "T");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).sender).toEqual({ name: "Jobs", email: "jobs@acme.test" });
  });

  it("asks for a real sender instead of calling Brevo with the placeholder address", async () => {
    vi.stubEnv("BREVO_API_KEY", KEY);
    const r = await sendMail("c@x.test", "S", "T");
    expect(r.sent).toBe(false);
    expect(r.reason).toMatch(/verified in Brevo/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("turns Brevo errors into plain reasons, without the key", async () => {
    vi.stubEnv("BREVO_API_KEY", KEY); vi.stubEnv("MAIL_FROM", "Jobs <jobs@acme.test>");
    fetchMock.mockResolvedValueOnce(reply(401, { message: "Key not found" }));
    expect((await sendMail("c@x.test", "S", "T")).reason).toMatch(/rejected the API key/);
    fetchMock.mockResolvedValueOnce(reply(400, { message: "Sender is not valid" }));
    expect((await sendMail("c@x.test", "S", "T")).reason).toBe("Brevo did not accept the message: Sender is not valid");
    fetchMock.mockResolvedValueOnce(reply(429));
    expect((await sendMail("c@x.test", "S", "T")).reason).toMatch(/limiting requests/);
    fetchMock.mockRejectedValueOnce(new Error("getaddrinfo ENOTFOUND"));
    const r = await sendMail("c@x.test", "S", "T");
    expect(r).toEqual({ sent: false, reason: "Could not reach Brevo. Check the server's internet connection." });
    expect(JSON.stringify(r)).not.toContain(KEY);
  });
});

describe("checkEmailService", () => {
  it("checks that the outbox is writable", async () => { expect((await checkEmailService()).ok).toBe(true); });

  it("asks Brevo for the account to prove the key works", async () => {
    vi.stubEnv("BREVO_API_KEY", KEY);
    fetchMock.mockResolvedValueOnce(reply(200, { email: "owner@acme.test" }));
    expect(await checkEmailService()).toEqual({ ok: true, detail: "Brevo accepted the key (account owner@acme.test)." });
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.brevo.com/v3/account");
    fetchMock.mockResolvedValueOnce(reply(401));
    expect((await checkEmailService()).ok).toBe(false);
  });

  it("says plainly that the demo sends nothing", async () => {
    vi.stubEnv("DEMO_SITE", "1");
    expect((await checkEmailService()).detail).toMatch(/no email is sent/i);
  });
});
