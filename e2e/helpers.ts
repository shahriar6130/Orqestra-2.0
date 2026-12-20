// Shared helpers for the browser tests. They talk to the app named in E2E_BASE_URL, which `npm run e2e`
// starts on a throwaway database filled with the demo company (every user has the same password).
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { DEMO_HOLIDAYS } from "../src/server/demo/seed";

export const BASE = process.env.E2E_BASE_URL ?? "";
export const PASSWORD = "Correct-horse-12";
export const enabled = Boolean(BASE);

export const USERS = {
  owner: "amina.rahman@brightwave.example",
  admin: "rukhsana.parvin@brightwave.example",
  engManager: "tanvir.ahmed@brightwave.example",
  salesManager: "sohel.rana@brightwave.example",
  engineer: "rafiq.hasan@brightwave.example",
  engineer2: "sadia.islam@brightwave.example",
  salesperson: "farzana.yeasmin@brightwave.example",
};

export async function launch(): Promise<Browser> {
  return chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined });
}

function entranceForEmail(email: string): string {
  if (email === USERS.owner) return "/super-admin";
  if (email === USERS.admin) return "/admin";
  return "/employee";
}

/** A fresh browser session signed in as `email`. Each person gets their own context, so cookies never mix. */
export async function signedIn(browser: Browser, email: string): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto(`${BASE}${entranceForEmail(email)}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.fill("#email", email);
  await page.fill("#password", PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/(dashboard|portal)$/, { timeout: 60_000 });
  return { ctx, page };
}

export async function text(page: Page, path: string): Promise<string> {
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await settled(page);
  return page.locator("body").innerText();
}

/**
 * Waits until the page has finished streaming: the document is loaded, no loading skeleton
 * (role="status" aria-busy="true") is left, and the address has stopped changing (pages such as
 * /audit redirect on the client once their stream arrives).
 */
export async function settled(page: Page): Promise<void> {
  const deadline = Date.now() + 60_000;
  let last = "";
  while (Date.now() < deadline) {
    try {
      const state = await page.evaluate(() => document.readyState === "complete" && !document.querySelector('[role="status"][aria-busy="true"]') ? location.href : "");
      if (state && state === last) return;
      last = state;
    } catch {
      last = ""; // the page navigated while it was being checked
    }
    await page.waitForTimeout(250);
  }
  throw new Error(`page did not settle: ${page.url()}`);
}

/** A Sunday at least `daysAhead` days from now (Sunday to Thursday are working days in the default policy), never a demo holiday. */
export function futureSunday(daysAhead = 30): string {
  const holidays = new Set<string>(DEMO_HOLIDAYS.map((h) => h.d));
  const d = new Date(Date.now() + daysAhead * 86_400_000);
  while (d.getUTCDay() !== 0 || holidays.has(d.toISOString().slice(0, 10))) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Fills the job form's criteria. The form starts with one technical and one other criterion; the first
 * label goes in the technical row and the rest in "other" rows, adding rows as needed.
 */
export async function fillCriteria(page: Page, labels: string[]): Promise<void> {
  const [first, ...rest] = labels;
  if (first !== undefined) await page.getByLabel("Technical criteria: criterion 1", { exact: true }).fill(first);
  for (const [i, label] of rest.entries()) {
    const input = page.getByLabel(`Other criteria: criterion ${i + 1}`, { exact: true });
    if (!(await input.count())) await page.getByRole("button", { name: "Add other criterion" }).click();
    await input.fill(label);
  }
}
