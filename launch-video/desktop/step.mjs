// Drives the local Epoch site (synthetic data, local test account) and captures 1920x1080 @2x screens.
// Usage: node step.mjs <url-or-path> <shot-name> [--folder] [--click "text"]... [--wait ms]
import { chromium } from "playwright";
import { readFileSync, existsSync } from "node:fs";
const BASE = "http://127.0.0.1:3000", DIR = new URL(".", import.meta.url).pathname;
const STATE = DIR + "state.json";
const acct = Object.fromEntries(readFileSync(DIR + "../demo-data/.demo-account", "utf8").trim().split("\n").map((l) => l.split("=")));
const args = process.argv.slice(2); const [target, name] = args;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2, storageState: existsSync(STATE) ? STATE : undefined });
const page = await ctx.newPage();
await page.goto(BASE + "/login");
await page.waitForLoadState("networkidle").catch(() => {});
await page.waitForTimeout(800);
if (page.url().includes("/login") && await page.getByLabel("Email address").isVisible()) {
  await page.getByLabel("Email address").fill(acct.email);
  await page.getByLabel("Password").fill(acct.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/dashboard");
}
await page.goto(target.startsWith("http") ? target : BASE + target);
await page.waitForLoadState("networkidle").catch(() => {});
for (let i = 2; i < args.length; i++) {
  if (args[i] === "--folder") { const f = args[i + 1] && !args[i + 1].startsWith("--") ? args[++i] : "mds01-demo-patient"; await page.locator('input[type="file"][multiple]').setInputFiles(DIR + "../demo-data/" + f); }
  if (args[i] === "--click") await page.getByRole("button", { name: args[++i] }).or(page.getByRole("link", { name: args[i] })).first().click();
  if (args[i] === "--xy") { await page.mouse.click(Number(args[i + 1]), Number(args[i + 2])); i += 2; }
  if (args[i] === "--scroll") { await page.mouse.wheel(0, Number(args[++i])); }
  if (args[i] === "--seek") { await page.getByLabel("Seek through recording").fill(args[++i]); }
  if (args[i] === "--fill") { await page.getByLabel(args[i + 1]).fill(args[i + 2]); i += 2; }
  if (args[i] === "--link") await page.getByRole("link", { name: args[++i] }).first().click();
  if (args[i] === "--wait") await page.waitForTimeout(Number(args[++i]));
}
await page.waitForTimeout(1200);
// --boxes "a|b": for each text, print the page-px rects (scroll included) of the text and its rounded-card ancestors
const bi = args.indexOf("--boxes");
if (bi > 0) for (const t of args[bi + 1].split("|")) {
  const el = page.getByText(t, { exact: false }).first();
  console.log("BOX", t, JSON.stringify(await el.evaluate((n) => {
    const out = [];
    for (let e = n; e && out.length < 8; e = e.parentElement) {
      const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      if (e === n || parseFloat(cs.borderRadius) > 0) out.push({ tag: e.tagName, x: Math.round(r.x + scrollX), y: Math.round(r.y + scrollY), w: Math.round(r.width), h: Math.round(r.height), rad: cs.borderRadius });
    }
    return out;
  }).catch((e) => String(e).slice(0, 80))));
}
await page.screenshot({ path: `${DIR}shots/${name}.png`, fullPage: args.includes("--full") });
console.log("URL", page.url());
console.log((await page.locator("body").innerText()).slice(0, 2500));
await ctx.storageState({ path: STATE });
await browser.close();
