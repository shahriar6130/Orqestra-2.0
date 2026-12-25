import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { proxy } from "./proxy";

afterEach(() => vi.unstubAllEnvs());

describe("company app routing", () => {
  it("shows the advertising page at / on the public demo only", () => {
    vi.stubEnv("DEMO_SITE", "1");
    vi.stubEnv("NEXT_PUBLIC_SITE_MODE", "paths");
    vi.stubEnv("WORK_HOST", ""); vi.stubEnv("PUBLIC_HOST", "");
    expect(proxy(new NextRequest("http://localhost:3000/")).headers.get("x-middleware-rewrite")).toBe("http://localhost:3000/welcome/index.html");
    expect(proxy(new NextRequest("http://localhost:3000/?demo=unavailable")).headers.get("x-middleware-rewrite")).toBe("http://localhost:3000/jobs?demo=unavailable");
    expect(proxy(new NextRequest("http://localhost:3000/welcome/assets/styles.css")).status).toBe(200);
  });

  it("never serves the advertising page from a company installation", () => {
    vi.stubEnv("DEMO_SITE", "");
    vi.stubEnv("NEXT_PUBLIC_SITE_MODE", "paths");
    vi.stubEnv("WORK_HOST", ""); vi.stubEnv("PUBLIC_HOST", "");
    expect(proxy(new NextRequest("http://localhost:3000/")).headers.get("x-middleware-rewrite")).toBe("http://localhost:3000/jobs");
    expect(proxy(new NextRequest("http://localhost:3000/welcome/index.html")).status).toBe(404);
    expect(proxy(new NextRequest("http://localhost:3000/welcome")).status).toBe(404);
  });
});
