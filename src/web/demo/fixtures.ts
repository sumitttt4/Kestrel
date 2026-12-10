/**
 * Sample data for the public `/demo`. Everything here is made up and lives
 * only in the visitor's browser tab. Loaded lazily with the demo route, so
 * neither the landing page nor `/app` ever ships it.
 */
import type { UIMessage } from "ai"
import { DEFAULT_RULES } from "@/shared/protocol"
import type { BotState, FileNode, HubState, PermissionRules, SkillPreview } from "@/shared/protocol"

export interface DemoBotSeed {
  state: BotState
  messages: UIMessage[]
  tree: FileNode
  files: Record<string, string>
}

export interface DemoSeed {
  hub: HubState
  bots: Record<string, DemoBotSeed>
}

const MIN = 60_000

const RULES: PermissionRules = { ...DEFAULT_RULES, run_code: "ask_first", browser_drive: "ask_first", local_cli: "ask_first" }

// ── Files ───────────────────────────────────────────────────────────────

export const REPORT_MD = `# Pricing changes, Q4 2026

Compared on 2026-12-10 against the September snapshot.

## Acme

- **Team** went from $25 to $29 per seat per month (+16%). This is the only increase across the three vendors, and it lands right before most annual renewals in January.
- Starter and Scale are unchanged.

## Northwind

No changes. Pro stays at $34.

## Contoso

The page returned HTTP 503. I'll retry on the next run.

## Next step

\`\`\`bash
python diff_prices.py data/acme-pricing.json data/northwind-pricing.json --format markdown --out reports/diff.md
\`\`\`
`

export const DIFF_MD = `# Price diff

| Vendor | Plan | Before | Now | Change |
|---|---|---|---|---|
| Acme | Team | $25 | $29 | +16% |
| Northwind | Pro | $34 | $34 | none |

1 change across 6 plans.
`

const ACME_JSON = JSON.stringify(
  {
    vendor: "acme",
    fetchedAt: "2026-12-10T08:14:00Z",
    currency: "USD",
    plans: [
      { name: "Starter", price: 9, unit: "seat/month" },
      { name: "Team", price: 29, unit: "seat/month", previous: 25 },
      { name: "Scale", price: 99, unit: "seat/month" },
    ],
  },
  null,
  2
)

const NORTHWIND_JSON = JSON.stringify(
  {
    vendor: "northwind",
    fetchedAt: "2026-12-10T08:14:03Z",
    currency: "USD",
    plans: [
      { name: "Basic", price: 12, unit: "seat/month" },
      { name: "Pro", price: 34, unit: "seat/month" },
      { name: "Business", price: 89, unit: "seat/month" },
    ],
  },
  null,
  2
)

const DIFF_PY = `"""Compare two saved price tables and write a markdown summary."""
import argparse
import json
from pathlib import Path


def load(path: str) -> dict:
    return json.loads(Path(path).read_text())


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("tables", nargs="+")
    parser.add_argument("--format", default="markdown")
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    rows = []
    for table in map(load, args.tables):
        for plan in table["plans"]:
            before = plan.get("previous", plan["price"])
            rows.append((table["vendor"], plan["name"], before, plan["price"]))

    lines = ["| Vendor | Plan | Before | Now |", "|---|---|---|---|"]
    lines += [f"| {v} | {p} | \${b} | \${n} |" for v, p, b, n in rows]
    Path(args.out).write_text("\\n".join(lines) + "\\n")


if __name__ == "__main__":
    main()
`

const SCOUT_README = `# Scout's workspace

- \`data/\` holds the raw price tables, one JSON file per vendor.
- \`reports/\` holds the weekly briefs.
- \`diff_prices.py\` compares two tables.
`

const RECONCILE_CSV = `invoice,vendor,amount,status
INV-10-001,Northwind,1240.00,matched
INV-10-002,Northwind,86.50,matched
INV-10-003,Acme,2900.00,flagged: amount differs from PO
`

const TRIAGE_RULES = `# When to open a ticket

Open a ticket only for a real outage:

- Status page shows **major** or **partial** outage, or
- More than 5 support webhooks about the same endpoint in 10 minutes.

Ignore single timeouts and anything marked *maintenance*.
`

function file(path: string, size: number): FileNode {
  return { path, name: path.split("/").pop()!, kind: "file", size }
}

function dir(path: string, children: FileNode[]): FileNode {
  return { path, name: path.split("/").pop()!, kind: "dir", children }
}

/** Build a tree from a flat file map. */
export function treeOf(files: Record<string, string>, emptyDirs: string[] = []): FileNode {
  const root = dir("/workspace", [])
  const ensure = (path: string): FileNode => {
    if (path === "/workspace") return root
    const parent = ensure(path.slice(0, path.lastIndexOf("/")))
    let node = parent.children!.find((c) => c.path === path)
    if (!node) {
      node = dir(path, [])
      parent.children!.push(node)
    }
    return node
  }
  for (const d of emptyDirs) ensure(d)
  for (const [path, content] of Object.entries(files)) {
    ensure(path.slice(0, path.lastIndexOf("/"))).children!.push(file(path, new Blob([content]).size))
  }
  const sort = (n: FileNode) => {
    n.children?.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "dir" ? -1 : 1))
    n.children?.forEach(sort)
  }
  sort(root)
  return root
}

// ── Live View stand-in ──────────────────────────────────────────────────

/** A fake sign-in page for the Live View pane. A data: URL makes no request. */
export const LIVE_VIEW_URL =
  "data:text/html;charset=utf-8," +
  encodeURIComponent(`<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;height:100%;font-family:ui-sans-serif,system-ui,sans-serif;background:#f4f4f5;color:#18181b}
  .wrap{display:flex;height:100%;align-items:center;justify-content:center}
  .card{width:300px;background:#fff;border:1px solid #e4e4e7;border-radius:12px;padding:28px}
  h1{font-size:16px;margin:0 0 4px}p{margin:0 0 18px;color:#71717a;font-size:13px}
  label{display:block;font-size:12px;color:#52525b;margin:10px 0 4px}
  input{box-sizing:border-box;width:100%;height:34px;border:1px solid #d4d4d8;border-radius:7px;padding:0 10px;font:inherit}
  button{margin-top:18px;width:100%;height:36px;border:0;border-radius:7px;background:#18181b;color:#fff;font:inherit;cursor:pointer}
  small{display:block;margin-top:14px;color:#a1a1aa;font-size:11px;text-align:center}
</style></head><body><div class="wrap"><form class="card" onsubmit="event.preventDefault();this.querySelector('small').textContent='Signed in (demo). Press I\\'m done in Kestrel.'">
<h1>Northwind Billing</h1><p>Sign in to continue</p>
<label>Email</label><input type="email" placeholder="finance@yourco.com">
<label>Password</label><input type="password" placeholder="Anything works in the demo">
<button type="submit">Sign in</button><small>Demo page. Nothing you type leaves this tab.</small>
</form></div></body></html>`)

// ── Skill preview ───────────────────────────────────────────────────────

export const SKILL_PREVIEW: SkillPreview = {
  name: "webapp-testing",
  description: "Drive a local web app with Playwright to check UI flows and capture screenshots.",
  source: "anthropics/skills",
  commit: "9c2d71e0f4b85a3c6e1d2f7a8b9c0d1e2f3a4b5c",
  path: "skills/webapp-testing",
  files: [
    { path: "SKILL.md", size: 4200 },
    { path: "examples/console_logging.md", size: 900 },
    { path: "scripts/with_server.py", size: 3100 },
    { path: "scripts/run.sh", size: 400 },
  ],
  skillMd:
    "# Web app testing\n\nUse Playwright to test local web apps.\n\n## When to use\n\n- Verifying a UI change\n- Capturing screenshots of a flow\n\n## How\n\n1. Start the dev server.\n2. Open the page and wait for network idle.\n3. Check the console for errors before you assert.\n\n```python\nfrom playwright.sync_api import sync_playwright\n```",
  digest: "c".repeat(64),
  skipped: ["scripts/with_server.py", "scripts/run.sh"],
}

// ── Seed ────────────────────────────────────────────────────────────────

const LONG_URL = "https://www.contoso.com/pricing/enterprise-plans/2026/q4/compare?region=emea&currency=eur&seats=250&billing=annual"

function msg(m: Record<string, unknown>) {
  return m as unknown as UIMessage
}

export function createSeed(now = Date.now()): DemoSeed {
  const scoutFiles: Record<string, string> = {
    "/workspace/README.md": SCOUT_README,
    "/workspace/diff_prices.py": DIFF_PY,
    "/workspace/data/acme-pricing.json": ACME_JSON,
    "/workspace/data/northwind-pricing.json": NORTHWIND_JSON,
    "/workspace/reports/pricing-dec-10.md": REPORT_MD,
  }
  const ledgerFiles: Record<string, string> = {
    "/workspace/reconcile/2026-10.csv": RECONCILE_CSV,
    "/workspace/README.md": "# Ledger\n\nInvoices land in `invoices/<month>/`. The reconcile sheet for each month is in `reconcile/`.\n",
  }
  const triageFiles: Record<string, string> = {
    "/workspace/rules.md": TRIAGE_RULES,
  }

  const scout: BotState = {
    id: "scout",
    name: "Scout",
    look: { shape: 1, hue: 215 },
    role: "Watch competitor pricing pages and write a weekly brief with what changed and why it matters.",
    status: "needs_approval",
    activeTask: "Compare Q4 pricing across Acme, Northwind and Contoso",
    rules: RULES,
    maxSteps: 24,
    bridge: { preferLocal: true, cli: "claude" },
    routines: [
      {
        id: "r1",
        task: "Check the three pricing pages for changes",
        schedule: { kind: "every", seconds: 3600 },
        enabled: true,
        gatekeeper: true,
        lastRunAt: now - 42 * MIN,
        lastDecision: { verdict: "IGNORE", reason: "No pricing table changed since the last run.", at: now - 42 * MIN },
      },
    ],
    browser: { phase: "idle", updatedAt: now - 5 * MIN, engine: "kitesurf", pageUrl: "https://acme.dev/pricing" },
    artifacts: [
      { path: "/workspace/reports/pricing-dec-10.md", change: "created", at: now - 2 * MIN, toolCallId: "t4" },
      { path: "/workspace/data/acme-pricing.json", change: "modified", at: now - 4 * MIN },
    ],
    webhook: { enabled: true, lastEventAt: now - 18 * MIN, lastDecision: { verdict: "WAKE", reason: "Stripe price.updated event for the Team plan.", at: now - 18 * MIN } },
  }

  const ledger: BotState = {
    id: "ledger",
    name: "Ledger",
    look: { shape: 6, hue: 150 },
    role: "Download monthly invoices from vendor portals and reconcile them against the spreadsheet.",
    status: "needs_login",
    activeTask: "Download November invoices from the Northwind billing portal",
    rules: RULES,
    maxSteps: 24,
    bridge: { preferLocal: false, cli: "codex" },
    routines: [
      { id: "r3", task: "Download last month's invoices from every vendor portal", schedule: { kind: "cron", cron: "0 7 1 * *" }, enabled: true, gatekeeper: false, lastRunAt: now - 20 * MIN },
    ],
    browser: {
      phase: "needs_login",
      updatedAt: now - 30_000,
      liveViewUrl: LIVE_VIEW_URL,
      liveViewFetchedAt: now,
      pageUrl: "https://billing.northwind.io/login?next=%2Finvoices%2F2026-11",
      title: "Northwind Billing · Sign in",
      instructions: "Sign in to Northwind Billing with the finance account. Two-factor codes go to the shared phone.",
      toolCallId: "call_login",
      engine: "chromium",
    },
    artifacts: [],
    webhook: { enabled: false },
  }

  const triage: BotState = {
    id: "triage",
    name: "Triage",
    look: { shape: 5, hue: 28 },
    role: "Read incoming support webhooks and open a ticket only for real outages.",
    status: "scheduled",
    activeTask: "Every 15 min · webhook on",
    rules: RULES,
    maxSteps: 16,
    bridge: { preferLocal: false, cli: "gemini" },
    routines: [{ id: "r2", task: "Scan the status page and open incidents", schedule: { kind: "cron", cron: "*/15 * * * *" }, enabled: true, gatekeeper: true }],
    browser: { phase: "idle", updatedAt: 0 },
    artifacts: [],
    webhook: { enabled: true, lastEventAt: now - 2 * MIN, lastDecision: { verdict: "WAKE", reason: "PagerDuty incident.triggered for api-gateway (P2).", at: now - 2 * MIN } },
  }

  const scoutMessages = [
    msg({ id: "u1", role: "user", metadata: { origin: "chat", at: now - 12 * MIN }, parts: [{ type: "text", text: "Check the three pricing pages and tell me what moved this quarter. Put the details in a report." }] }),
    msg({
      id: "a1",
      role: "assistant",
      parts: [
        { type: "step-start" },
        { type: "tool-set_task", toolCallId: "t0", state: "output-available", input: { task: "Compare Q4 pricing across Acme, Northwind and Contoso" }, output: { ok: true } },
        { type: "tool-web_read", toolCallId: "t1", state: "output-available", input: { url: "https://acme.dev/pricing" }, output: { engine: "kitesurf", markdown: "Starter $9 · Team $29 · Scale $99 per seat per month. Annual billing saves 20%." } },
        { type: "tool-web_read", toolCallId: "t2", state: "output-available", input: { url: "https://northwind.io/plans" }, output: { engine: "kitesurf", markdown: "Basic $12 · Pro $34 · Business $89 per seat per month." } },
        { type: "tool-web_read", toolCallId: "t3", state: "output-error", input: { url: LONG_URL }, errorText: "Kitesurf timed out after 15s; retried with Chromium and the page returned HTTP 503 Service Unavailable." },
        { type: "tool-write", toolCallId: "t4", state: "output-available", input: { path: "/workspace/reports/pricing-dec-10.md", content: "# Pricing changes, Q4 2026" }, output: { path: "/workspace/reports/pricing-dec-10.md", bytes: REPORT_MD.length } },
        {
          type: "text",
          text: "Here is what moved since September:\n\n| Vendor | Plan | Before | Now |\n|---|---|---|---|\n| Acme | Team | $25 | **$29** |\n| Northwind | Pro | $34 | $34 |\n\nContoso's page returned an error, so I couldn't compare it. I'd like to run a short script to diff the saved price tables.",
        },
        {
          type: "tool-exec",
          toolCallId: "t5",
          state: "approval-requested",
          input: { command: "python diff_prices.py data/acme-pricing.json data/northwind-pricing.json --format markdown --out reports/diff.md", backend: "shell" },
          approval: { id: "ap1" },
        },
      ],
    }),
  ]

  const ledgerMessages = [
    msg({ id: "u2", role: "user", metadata: { origin: "routine", at: now - 20 * MIN }, parts: [{ type: "text", text: "[routine] Download November invoices from the Northwind billing portal" }] }),
    msg({
      id: "a2",
      role: "assistant",
      parts: [
        { type: "tool-set_task", toolCallId: "l0", state: "output-available", input: { task: "Download November invoices from the Northwind billing portal" }, output: { ok: true } },
        { type: "tool-browser_execute", toolCallId: "b1", state: "output-available", input: { description: "Open the invoices page", code: "await page.goto('https://billing.northwind.io/invoices/2026-11')" }, output: { url: "https://billing.northwind.io/login" } },
        { type: "text", text: "The portal redirected to a sign-in page. I need you to sign in." },
        {
          type: "tool-request_login",
          toolCallId: "call_login",
          state: "approval-requested",
          input: { instructions: "Sign in to Northwind Billing with the finance account. Two-factor codes go to the shared phone.", url: "https://billing.northwind.io/login" },
          approval: { id: "ap2" },
        },
      ],
    }),
  ]

  const hub: HubState = {
    bots: [scout, ledger, triage].map((b) => ({ id: b.id, name: b.name, role: b.role, look: b.look, status: b.status, activeTask: b.activeTask, updatedAt: now - MIN })),
    board: [
      { id: "c1", botId: "scout", botName: "Scout", title: "Compare Q4 pricing across Acme, Northwind and Contoso", column: "needs_attention", detail: "Wants to run python diff_prices.py in the sandbox", source: "chat", createdAt: now - 12 * MIN, updatedAt: now - MIN },
      { id: "c2", botId: "ledger", botName: "Ledger", title: "Download November invoices from the Northwind billing portal", column: "needs_attention", detail: "Needs you to sign in to billing.northwind.io", source: "routine", createdAt: now - 20 * MIN, updatedAt: now - 30_000 },
      { id: "c3", botId: "triage", botName: "Triage", title: "Scan the status page and open incidents", column: "queued", source: "routine", createdAt: now - 3 * MIN, updatedAt: now - 3 * MIN },
      { id: "c4", botId: "triage", botName: "Triage", title: "Webhook: PagerDuty incident.triggered for api-gateway (P2)", column: "working", source: "webhook", createdAt: now - 2 * MIN, updatedAt: now - 20_000 },
      { id: "c5", botId: "scout", botName: "Scout", title: "Summarize the Northwind changelog for December", column: "completed", detail: "Saved reports/northwind-changelog.md", source: "chat", createdAt: now - 180 * MIN, updatedAt: now - 120 * MIN },
      { id: "c6", botId: "ledger", botName: "Ledger", title: "Reconcile October invoices", column: "completed", detail: "14 invoices matched, 1 flagged", source: "bridge", createdAt: now - 26 * 60 * MIN, updatedAt: now - 25 * 60 * MIN },
    ],
    skills: [
      {
        id: "anthropics-skills-skills-pdf",
        name: "pdf",
        description: "Read, fill and merge PDF forms. Extract tables into CSV.",
        source: "anthropics/skills",
        commit: "4e1c0b7d9a2f63e58b1d0c4a7f2e9b6d3c8a1f05",
        path: "skills/pdf",
        files: [
          { path: "SKILL.md", size: 6100 },
          { path: "forms.md", size: 3200 },
          { path: "scripts/fill_form.py", size: 4100 },
        ],
        skillMd: "# PDF\n\nUse **pypdf** to read forms.\n\n- Extract fields first\n- Never flatten a form before a person reviews it",
        scope: "all",
        digest: "a".repeat(64),
        installedAt: now - 3 * 24 * 60 * MIN,
      },
    ],
    bridge: { online: true, clis: ["claude", "codex"], host: "your-laptop.local", platform: "darwin", version: "0.1.0", connectedAt: now - 30 * MIN, lastSeenAt: now - 10_000 },
  }

  return {
    hub,
    bots: {
      scout: { state: scout, messages: scoutMessages, files: scoutFiles, tree: treeOf(scoutFiles) },
      ledger: { state: ledger, messages: ledgerMessages, files: ledgerFiles, tree: treeOf(ledgerFiles, ["/workspace/invoices"]) },
      triage: { state: triage, messages: [], files: triageFiles, tree: treeOf(triageFiles) },
    },
  }
}

/** Starting state for a bot created in the demo. */
export function newBotSeed(id: string, name: string, role: string, now = Date.now()): DemoBotSeed {
  const files = { "/workspace/README.md": `# ${name}\n\n${role || "No job description yet."}\n` }
  return {
    state: {
      id,
      name,
      role,
      status: "idle",
      rules: { ...DEFAULT_RULES },
      maxSteps: 24,
      bridge: { preferLocal: false, cli: "claude" },
      routines: [],
      browser: { phase: "idle", updatedAt: now },
      artifacts: [],
      webhook: { enabled: false },
    },
    messages: [],
    files,
    tree: treeOf(files),
  }
}
