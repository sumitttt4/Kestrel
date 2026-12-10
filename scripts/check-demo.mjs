// End-to-end check for the public /demo. Run `pnpm build` first, then
// `pnpm check:demo`. Needs Playwright with a Chromium (`npx playwright install chromium`).
//
// It serves the built SPA with no backend at all, clicks through the demo,
// and fails if any request reaches /agents/* or /api/*, or a WebSocket opens.
import http from "node:http"
import fs from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"

const require = createRequire(import.meta.url)
let chromium
try {
  ;({ chromium } = require("playwright"))
} catch {
  console.error("Playwright is not installed. Run: npm i -g playwright && npx playwright install chromium")
  process.exit(2)
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.cloudflare/output/v0/workers/default/assets")
if (!fs.existsSync(path.join(ROOT, "index.html"))) {
  console.error(`No build at ${ROOT}. Run pnpm build first.`)
  process.exit(2)
}

const TYPES = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".svg": "image/svg+xml", ".png": "image/png" }
const backendHits = []
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname)
  if (p.startsWith("/agents/") || p.startsWith("/api/")) {
    backendHits.push(p)
    res.writeHead(404).end()
    return
  }
  let file = path.join(ROOT, p)
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(ROOT, "index.html")
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" })
  fs.createReadStream(file).pipe(res)
})
await new Promise((r) => server.listen(0, "127.0.0.1", r))
const base = `http://127.0.0.1:${server.address().port}`

const failures = []
const check = async (name, fn) => {
  try {
    await fn()
    console.log(`  ok  ${name}`)
  } catch (e) {
    failures.push(name)
    console.log(`  FAIL ${name}\n       ${String(e.message ?? e).split("\n")[0]}`)
  }
}

const browser = await chromium.launch()
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
const sockets = []
const badRequests = []
const errors = []
page.on("websocket", (ws) => sockets.push(ws.url()))
page.on("request", (r) => {
  const u = new URL(r.url())
  if (u.origin === base && (u.pathname.startsWith("/agents/") || u.pathname.startsWith("/api/"))) badRequests.push(u.pathname)
})
page.on("pageerror", (e) => errors.push(e.message))
page.on("console", (m) => m.type() === "error" && errors.push(m.text()))


console.log("Kestrel /demo check")

await check("renders the demo with its badge and redirects to the first bot", async () => {
  await page.goto(`${base}/demo`)
  await page.getByTestId("demo-badge").waitFor()
  await page.waitForURL(/\/demo\/bots\/scout$/)
  await page.getByRole("heading", { name: "Scout" }).waitFor()
  await page.getByText("Interactive demo").waitFor()
})

await check("Approve resolves the card and appends a follow-up", async () => {
  await page.getByRole("button", { name: "Approve" }).click()
  await page.getByText("The script ran cleanly").waitFor({ timeout: 15_000 })
  if (await page.getByRole("button", { name: "Approve" }).count()) throw new Error("Approve button still shown")
})

await check("Workspace .md opens as Preview and toggles to Source", async () => {
  await page.getByRole("radio", { name: "Workspace" }).click()
  await page.locator('button[title="/workspace/reports/pricing-dec-10.md"]').click()
  await page.getByRole("heading", { name: "Pricing changes, Q4 2026" }).waitFor()
  await page.getByRole("radio", { name: "Source" }).click()
  await page.locator("table td", { hasText: "# Pricing changes, Q4 2026" }).waitFor()
  await page.getByRole("radio", { name: "Preview" }).click()
  await page.getByRole("heading", { name: "Pricing changes, Q4 2026" }).waitFor()
})

await check("switching bots in the rail opens Ledger's sign-in takeover", async () => {
  await page.getByRole("link", { name: /Ledger/ }).click()
  await page.waitForURL(/\/demo\/bots\/ledger$/)
  await page.getByRole("radio", { name: "Browser" }).click()
  await page.getByText("Ledger needs you to sign in").waitFor()
  await page.frameLocator('iframe[title="Live View"]').getByText("Northwind Billing").waitFor()
})

await check("I'm done clears the takeover and resumes the bot", async () => {
  await page.getByRole("button", { name: "I'm done" }).first().click()
  await page.getByText("INV-11-003").first().waitFor({ timeout: 15_000 })
  if (await page.getByText("Ledger needs you to sign in").count()) throw new Error("takeover banner still shown")
})

await check("a typed prompt streams a scripted reply", async () => {
  await page.getByRole("link", { name: /Triage/ }).click()
  await page.waitForURL(/\/demo\/bots\/triage$/)
  const box = page.getByPlaceholder("Give Triage a task")
  await box.fill("Is the API down right now?")
  await box.press("Enter")
  await page.getByText("Is the API down right now?").first().waitFor()
  await page.getByText(/scripted in your browser/).waitFor({ timeout: 15_000 })
})

await check("Mission Board reflects what happened", async () => {
  await page.getByRole("radio", { name: /Mission Board/ }).click()
  await page.waitForURL(/\/demo\/board$/)
  const done = page.locator("section", { has: page.getByText("Completed", { exact: true }) })
  await done.getByText("Compare Q4 pricing across Acme, Northwind and Contoso").waitFor()
  await done.getByText("3 invoices downloaded, 1 flagged").waitFor()
  await page.getByRole("radio", { name: "Workbench" }).click()
  await page.waitForURL(/\/demo\/bots\//)
})

await check("Skill drawer inspects and pins a skill in memory", async () => {
  await page.getByRole("button", { name: /Skills/ }).click()
  await page.getByRole("radio", { name: "Add a skill" }).click()
  const input = page.getByLabel("Skill source")
  await input.fill("https://github.com/anthropics/skills/tree/main/skills/webapp-testing")
  await input.press("Enter")
  await page.getByText("webapp-testing").first().waitFor({ timeout: 10_000 })
  await page.getByText(/9c2d71e/).first().waitFor()
  await page.getByRole("button", { name: "Pin to All Bots" }).click()
  await page.getByRole("radio", { name: "Pinned (2)" }).waitFor()
  await page.keyboard.press("Escape")
})

await check("no request to /agents/* or /api/*, and no WebSocket", async () => {
  const hits = [...new Set([...badRequests, ...backendHits])]
  if (hits.length) throw new Error(`backend requests: ${hits.join(", ")}`)
  if (sockets.length) throw new Error(`WebSockets opened: ${sockets.join(", ")}`)
})

await check("no page errors", async () => {
  if (errors.length) throw new Error(errors.slice(0, 3).join(" | "))
})

await browser.close()
server.close()
if (failures.length) {
  console.log(`\n${failures.length} check(s) failed`)
  process.exit(1)
}
console.log("\nAll demo checks passed")
