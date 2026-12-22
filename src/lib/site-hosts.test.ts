import { describe, expect, it } from "vitest";
import { hostConfig, isPublicPath, pathMode, routeByHost, routeByPath, siteBase, staffEntry } from "./site-hosts";

const cfg = hostConfig({ WORK_HOST: "work.acme.com", PUBLIC_HOST: "acme.com" });
const tok = "a".repeat(43);

describe("host config", () => {
  it("needs both hosts, different, well formed", () => {
    expect(cfg).toEqual({ work: "work.acme.com", site: "acme.com" });
    expect(hostConfig({})).toBeNull();
    expect(hostConfig({ WORK_HOST: "acme.com", PUBLIC_HOST: "acme.com" })).toBeNull();
    expect(hostConfig({ WORK_HOST: "bad host!", PUBLIC_HOST: "acme.com" })).toBeNull();
    expect(hostConfig({ WORK_HOST: "WORK.localhost:3000", PUBLIC_HOST: "localhost:3000" })).toEqual({ work: "work.localhost:3000", site: "localhost:3000" });
  });
});

describe("public host", () => {
  it("opens on the jobs page", () => expect(routeByHost("acme.com", "/", "", cfg)).toEqual({ action: "redirect", host: "acme.com", path: "/jobs" }));
  it("serves jobs, careers, candidate links and branding", () => {
    for (const p of ["/jobs", "/jobs/sign-in", "/jobs/me/interview/abc", "/interview/abc", "/careers/x", "/api/jobs/apply", "/api/branding/logo", `/portal/${tok}`]) expect(routeByHost("acme.com", p, "", cfg), p).toEqual({ action: "next" });
  });
  it("sends every staff page to the work host, keeping the query", () => {
    expect(routeByHost("acme.com", "/dashboard", "?a=1", cfg)).toEqual({ action: "redirect", host: "work.acme.com", path: "/dashboard?a=1" });
    expect(routeByHost("acme.com", "/portal/leave", "", cfg)).toMatchObject({ action: "redirect", host: "work.acme.com" });
    expect(routeByHost("acme.com", "/settings", "", cfg)).toMatchObject({ action: "redirect" });
  });
  it("does not expose staff APIs", () => {
    expect(routeByHost("acme.com", "/api/employees/export", "", cfg)).toEqual({ action: "notfound" });
    expect(routeByHost("acme.com", "/api/auth/oidc/start", "", cfg)).toEqual({ action: "notfound" });
  });
  it("does not treat look-alike paths as public", () => {
    expect(isPublicPath("/jobsearch")).toBe(false);
    expect(isPublicPath("/careers-admin")).toBe(false);
    expect(isPublicPath("/portal/tasks")).toBe(false);
    expect(isPublicPath("/interview")).toBe(false);
    expect(isPublicPath("/interviewer/x")).toBe(false);
  });
});

describe("work host", () => {
  it("serves the staff app, sign-in included", () => {
    for (const p of ["/", "/dashboard", "/hiring", "/api/cron/agents", "/portal/tasks"]) expect(routeByHost("work.acme.com", p, "", cfg), p).toEqual({ action: "next" });
  });
  it("sends visitors' pages to the public host", () => {
    expect(routeByHost("work.acme.com", "/jobs/x", "?q=1", cfg)).toEqual({ action: "redirect", host: "acme.com", path: "/jobs/x?q=1" });
    expect(routeByHost("work.acme.com", `/portal/${tok}`, "", cfg)).toMatchObject({ host: "acme.com" });
    expect(routeByHost("work.acme.com", "/interview/app1", "", cfg)).toEqual({ action: "redirect", host: "acme.com", path: "/interview/app1" });
  });
  it("is a no-op without configuration or for unknown hosts", () => {
    expect(routeByHost("acme.com", "/dashboard", "", null)).toEqual({ action: "next" });
    expect(routeByHost("other.example", "/dashboard", "", cfg)).toEqual({ action: "next" });
  });
});

describe("links in emails", () => {
  it("uses the public host for candidates and the work host for staff", () => {
    const env = { APP_URL: "https://work.acme.com", WORK_HOST: "work.acme.com", PUBLIC_HOST: "acme.com" };
    expect(siteBase("public", env)).toBe("https://acme.com");
    expect(siteBase("work", env)).toBe("https://work.acme.com");
    expect(siteBase("public", { APP_URL: "http://localhost:3000/" })).toBe("http://localhost:3000");
  });
});

describe("one address: / is public, /work is the office", () => {
  it("is opt-in and never combined with two hosts", () => {
    expect(pathMode({})).toBe(false);
    expect(pathMode({ NEXT_PUBLIC_SITE_MODE: "paths" })).toBe(true);
    expect(pathMode({ NEXT_PUBLIC_SITE_MODE: "paths", WORK_HOST: "work.acme.com", PUBLIC_HOST: "acme.com" })).toBe(false);
  });
  it("shows the jobs portal at the root and the office sign-in under /work", () => {
    expect(routeByPath("/")).toEqual({ action: "rewrite", to: "/jobs" });
    for (const path of ["/work/audience", "/work/audience/visitor"]) expect(routeByPath(path)).toEqual({ action: "next" });
    expect(routeByPath("/work")).toEqual({ action: "next" });
    expect(routeByPath("/work/admin")).toEqual({ action: "rewrite", to: "/admin" });
    expect(routeByPath("/work/dashboard")).toEqual({ action: "rewrite", to: "/dashboard" });
  });
  it("leaves everything else alone, and does not match look-alikes", () => {
    for (const p of ["/jobs", "/dashboard", "/workbench", "/network", "/api/jobs/apply"]) expect(routeByPath(p), p).toEqual({ action: "next" });
  });
  it("sends signed-out staff to /work only in this mode", () => {
    expect(staffEntry({})).toBe("/");
    expect(staffEntry({ NEXT_PUBLIC_SITE_MODE: "paths" })).toBe("/work");
  });
});
