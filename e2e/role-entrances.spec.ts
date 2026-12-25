import { request, type Browser, type Page } from "playwright";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BASE, enabled, launch, PASSWORD, USERS } from "./helpers";

async function submit(page: Page, email: string) {
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

it.skipIf(!enabled || process.env.E2E_EMPTY !== "1")("sends every entrance to setup before a company exists", async () => {
  const client = await request.newContext({ baseURL: BASE });
  try {
    for (const path of ["/", "/super-admin", "/admin", "/employee"]) {
      const response = await client.get(path, { maxRedirects: 0, timeout: 60_000 });
      expect(response.status(), path).toBe(307);
      expect(response.headers().location, path).toBe("/setup");
    }
  } finally { await client.dispose(); }
});

describe.skipIf(!enabled || process.env.E2E_EMPTY === "1")("role entrances", () => {
  let browser: Browser;
  beforeAll(async () => { browser = await launch(); });
  afterAll(async () => { await browser?.close(); });

  for (const { label, path, email, home } of [
    { label: "Super Admin", path: "/super-admin", email: USERS.owner, home: "/dashboard" },
    { label: "Admin", path: "/admin", email: USERS.admin, home: "/dashboard" },
    { label: "Employee", path: "/employee", email: USERS.engineer, home: "/portal" },
  ]) {
    it(`keeps the legacy ${label} entrance and authenticates the matching account`, async () => {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      try {
        // Request the HTML first so a cold dev compilation does not race Chromium's navigation.
        if (path === "/super-admin") expect((await page.request.get(BASE, { timeout: 120_000 })).ok()).toBe(true);
        await page.goto(`${BASE}/`, { waitUntil: "commit", timeout: 90_000 });
        await page.getByRole("heading", { name: "Welcome back", exact: true }).waitFor();
        if (path === "/super-admin") {
          expect(await page.getByRole("link", { name: /^Enter as / }).count()).toBe(0);
          await page.getByLabel("Email", { exact: true }).waitFor();
          const shots = process.env.ORQ_ENTRANCE_SHOTS;
          if (shots) {
            await page.screenshot({ path: join(shots, "orqestra-role-mobile.png") });
            await page.setViewportSize({ width: 1280, height: 800 });
            await page.screenshot({ path: join(shots, "orqestra-role-desktop.png") });
            await page.setViewportSize({ width: 390, height: 844 });
          }
        }
        await page.goto(`${BASE}${path}`);
        await page.waitForURL(`${BASE}${path}`);
        await page.getByRole("heading", { name: `${label} sign in`, exact: true }).waitFor();
        const signInMain = page.locator("main").filter({ has: page.getByRole("heading", { name: `${label} sign in`, exact: true }) });
        expect(await signInMain.getAttribute("data-role-theme")).toBe(path === "/super-admin" ? "super-admin" : null);
        const back = page.getByRole("link", { name: "Back to role chooser" });
        expect(await back.innerText()).toBe("");
        expect(await back.getAttribute("href")).toBe("/");
        await expect.poll(() => page.getByRole("button", { name: "Sign in", exact: true }).isEnabled()).toBe(true);
        expect(await signInMain.locator("section p").count()).toBe(0);
        const shots = process.env.ORQ_ENTRANCE_SHOTS;
        if (shots && path === "/employee") {
          await page.screenshot({ path: join(shots, "orqestra-employee-sign-in-mobile.png"), animations: "disabled" });
        }
        await page.setViewportSize({ width: 1280, height: 800 });
        const formBox = await signInMain.locator(":scope > section").boundingBox();
        const panelBox = await signInMain.locator(":scope > aside").boundingBox();
        expect(formBox && panelBox).toBeTruthy();
        if (path === "/admin") expect(panelBox!.x).toBeLessThan(formBox!.x);
        else expect(formBox!.x).toBeLessThan(panelBox!.x);
        if (shots && path === "/employee") {
          await page.screenshot({ path: join(shots, "orqestra-employee-sign-in-desktop.png"), animations: "disabled" });
        }
        await page.setViewportSize({ width: 390, height: 844 });
        await submit(page, email);
        await page.waitForURL(`${BASE}${home}`);
        const workspace = page.locator('div[lang]:visible').filter({ has: page.locator('#workspace-sidebar') });
        await workspace.waitFor();
        expect(await workspace.getAttribute("data-role-theme")).toBe(path === "/super-admin" ? "super-admin" : null);
        if (path === "/super-admin") {
          await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
          await page.getByRole("heading", { name: "You’re signed in" }).waitFor();
          await page.getByText("Amina Rahman", { exact: true }).waitFor();
          await page.getByRole("link", { name: "Continue to workspace" }).waitFor();
          await page.getByRole("button", { name: "Log out", exact: true }).waitFor();
          if (shots) {
            await page.screenshot({ path: join(shots, "orq-signed-in-mobile.png"), animations: "disabled" });
            await page.setViewportSize({ width: 1280, height: 800 });
            await page.screenshot({ path: join(shots, "orq-signed-in-desktop.png"), animations: "disabled" });
          }
        }
        if (path === "/employee") {
          await page.goto(`${BASE}${path}`);
          await page.getByRole("button", { name: "Log out", exact: true }).click();
          await page.waitForURL(`${BASE}/`);
          await page.getByRole("heading", { name: "Welcome back" }).waitFor();
        }
      } finally { await page.close(); }
    });
  }

  it.each([[USERS.owner, "/dashboard"], [USERS.admin, "/dashboard"], [USERS.engineer, "/portal"]])("signs %s into the correct workspace from the shared form", async (email, home) => {
    const page = await browser.newPage();
    try {
      await page.goto(`${BASE}/`);
      await page.getByRole("heading", { name: "Welcome back" }).waitFor();
      await submit(page, email);
      await page.waitForURL(`${BASE}${home}`);
    } finally { await page.close(); }
  });

  it("signs in with SSO from the shared form without choosing a role", async () => {
    const page = await browser.newPage();
    try {
      await page.goto(`${BASE}/`);
      await page.getByRole("link", { name: "Sign in with Test SSO" }).click();
      await page.waitForURL(`${BASE}/portal`);
    } finally { await page.close(); }
  });

  it("removes the /sign-in endpoint", async () => {
    const page = await browser.newPage();
    try {
      const response = await page.request.get(`${BASE}/sign-in`, { maxRedirects: 0 });
      expect(response.status()).toBe(404);
    } finally { await page.close(); }
  });

  it("does not start a session for a valid employee password at the Super Admin entrance", async () => {
    const page = await browser.newPage();
    try {
      await page.goto(`${BASE}/super-admin`);
      await submit(page, USERS.engineer);
      await page.getByRole("alert").filter({ hasText: "This account uses the Employee entrance" }).waitFor();
      await page.getByRole("link", { name: "Back to role chooser" }).click();
      await page.waitForURL(`${BASE}/`);
      await page.goto(`${BASE}/portal`);
      expect(new URL(page.url()).pathname).toBe("/");
    } finally { await page.close(); }
  });

  it("keeps the chosen role through SSO and rejects a role mismatch", async () => {
    const page = await browser.newPage();
    try {
      await page.goto(`${BASE}/admin`);
      await page.getByRole("link", { name: /Test SSO/ }).click();
      await page.waitForURL(`${BASE}/admin?error=sso**`);
      await page.getByRole("alert").filter({ hasText: "Single sign-on did not work" }).waitFor();
      await page.goto(`${BASE}/portal`);
      expect(new URL(page.url()).pathname).toBe("/");
      await page.goto(`${BASE}/employee`);
      await page.getByRole("link", { name: /Test SSO/ }).click();
      await page.waitForURL(`${BASE}/portal`);
    } finally { await page.close(); }
  });
});
