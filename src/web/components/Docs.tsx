import { useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import { ArrowRight, Info } from "lucide-react"
import { linkProps } from "../lib/router"
import { cx } from "../lib/ui"
import { CodeBlock, REPO_URL, SiteNav, useScrollToHash } from "./Site"

/**
 * /docs: how to run Kestrel for free on a laptop or 24/7 on Cloudflare.
 * Static content only: no requests to /agents/* or /api/*, so it works on
 * the Pages build and the Worker build alike. Keep it in step with README.md.
 */

const SECTIONS = [
  { id: "local", title: "Run locally for free" },
  { id: "env", title: "Environment variables" },
  { id: "bridge", title: "Local CLI bridge" },
  { id: "deploy", title: "Deploy 24/7 on Cloudflare" },
  { id: "demo", title: "Host your own public demo" },
  { id: "how", title: "How Kestrel works" },
] as const
const IDS = SECTIONS.map((s) => s.id)

export function Docs() {
  useScrollToHash()
  const active = useActiveSection(IDS)
  const chips = useRef<HTMLElement>(null)
  // Phones: slide the section bar so the current section's chip is visible.
  useEffect(() => {
    const bar = chips.current
    const chip = bar?.querySelector<HTMLElement>(`[data-section="${active}"]`)
    if (!bar || !chip || bar.scrollWidth <= bar.clientWidth) return
    bar.scrollTo({ left: chip.offsetLeft - 16, behavior: "smooth" })
  }, [active])
  useEffect(() => {
    document.title = "Docs · Kestrel"
    return () => {
      document.title = "Kestrel: AI teammates you can watch work"
    }
  }, [])

  return (
    <div className="min-h-full bg-canvas text-ink">
      <SiteNav page="docs" />

      {/* Phones: the section list scrolls sideways under the top bar. */}
      <nav ref={chips} aria-label="Sections" className="sticky top-14 z-20 -mb-px overflow-x-auto border-b border-divider bg-canvas lg:hidden">
        <ol className="flex gap-1 px-4 py-2 text-[12.5px] whitespace-nowrap">
          {SECTIONS.map((s, i) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                data-section={s.id}
                aria-current={active === s.id ? "location" : undefined}
                className={cx("block rounded-full px-3 py-1", active === s.id ? "bg-raised text-ink" : "text-ink-2")}
              >
                {i + 1}. {s.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="mx-auto grid max-w-[1120px] gap-12 px-6 pt-12 pb-28 lg:grid-cols-[220px_minmax(0,1fr)] lg:pt-16">
        <aside className="hidden lg:block">
          <nav aria-label="Sections" className="sticky top-24">
            <div className="font-mono text-[11px] text-muted">on this page</div>
            <ol className="mt-3 space-y-0.5 border-l border-line text-[13px]">
              {SECTIONS.map((s, i) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    aria-current={active === s.id ? "location" : undefined}
                    className={cx(
                      "-ml-px block border-l py-1.5 pl-4 transition-colors",
                      active === s.id ? "border-accent text-ink" : "border-transparent text-ink-2 hover:text-ink",
                    )}
                  >
                    <span className="mr-1.5 font-mono text-[11px] text-muted">{i + 1}</span>
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
            <a {...linkProps("/demo")} className="mt-8 inline-flex items-center gap-1.5 text-[13px] font-medium text-accent-text hover:underline hover:underline-offset-4">
              Try the live demo <ArrowRight size={13} />
            </a>
          </nav>
        </aside>

        <main className="min-w-0 max-w-[760px]">
          <header>
            <div className="font-mono text-[12px] text-accent-text">docs</div>
            <h1 className="mt-2 font-display text-[40px] leading-[1.02] font-semibold tracking-[-0.045em] sm:text-[52px]">run kestrel: free vs. always-on cloud.</h1>
            <p className="mt-4 text-[15.5px] leading-relaxed text-ink-2">
              Kestrel is open source (MIT). Run the whole workbench on your laptop for $0, or deploy it to your own Cloudflare account so your bots work around the clock
              for $5 a month.
            </p>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              <Choice
                href="#local"
                title="Local & free · $0/mo"
                body="Full /app on Windows, macOS or Linux. Bots run while your laptop runs; heavy work can go to the CLI you already pay for."
              />
              <Choice
                href="#deploy"
                title="24/7 cloud · $5/mo"
                body="Workers Paid: always-on bots, schedules, webhooks and browser takeover, locked to your email with free Cloudflare Access."
                featured
              />
            </div>
          </header>

          <Section id="local" n={1} title="Quickstart: run locally for free ($0)">
            <p>You need:</p>
            <ul>
              <li>
                <b>Node 22</b> or newer and <b>pnpm 10</b> (run <C>corepack enable</C> once to get pnpm).
              </li>
              <li>
                <b>Git</b>.
              </li>
              <li>
                A free <b>Cloudflare account</b>. Locally, Workers and Durable Objects run on your machine, but the AI and Browser Run bindings always call Cloudflare, so the dev
                server signs in once. Light use fits in the free daily allowances.
              </li>
            </ul>
            <Step n={1} title="Get the code">
              <CodeBlock code={"git clone https://github.com/sumitttt4/Kestrel.git\ncd Kestrel\npnpm install"} label="terminal" />
            </Step>
            <Step n={2} title="Create your local settings">
              <CodeBlock code="cp .dev.vars.example .dev.vars" label="macOS / Linux" />
              <CodeBlock code="Copy-Item .dev.vars.example .dev.vars" label="Windows (PowerShell)" />
              <p>
                Then open <C>.dev.vars</C> and set <C>BRIDGE_SECRET</C> to a long random string (<C>openssl rand -hex 32</C> makes one). Everything else can stay as it is;
                see <A href="#env">Environment variables</A>.
              </p>
            </Step>
            <Step n={3} title="Sign in to Cloudflare and start">
              <CodeBlock code={"npx cf auth login\npnpm dev"} label="terminal" />
              <p>
                Open <C>http://localhost:3000/app</C>. With Cloudflare Access off, you are the local <C>demo</C> user. Create a bot from the left rail and give it a job.
              </p>
            </Step>
            <Step n={4} title="Optional: power bots with your CLI subscription">
              <p>
                In a second terminal, start the bridge so heavy turns go to <C>claude</C>, <C>codex</C> or <C>gemini</C> instead of a paid API. See{" "}
                <A href="#bridge">Local CLI bridge</A>.
              </p>
            </Step>
            <Note>
              <b>Windows, macOS and Linux</b> all work. On Windows use PowerShell or Windows Terminal; the bridge finds npm's <C>.cmd</C> shims and never flashes console
              windows. Bots only run while <C>pnpm dev</C> is running: close the terminal or let the laptop sleep and they pause.
            </Note>
          </Section>

          <Section id="env" n={2} title="Environment variables (.dev.vars)">
            <p>
              Secrets live in <C>.dev.vars</C> for local runs and in a secrets file (or the dashboard) in production. Never commit them: <C>.dev.vars</C> and{" "}
              <C>.dev.vars.*</C> are git-ignored, except the example.
            </p>
            <Table
              keyColumn
              head={["Name", "What it does", "Local", "Production"]}
              rows={[
                [<C>BRIDGE_SECRET</C>, "Shared secret the local bridge sends as a Bearer token on /api/bridge.", "Set it (for the bridge)", "Required secret"],
                [<C>ACCESS_TEAM_DOMAIN</C>, "Your Zero Trust team domain, e.g. yourteam.cloudflareaccess.com. Turns on Access JWT checks.", "Leave empty", "Required to lock /app"],
                [<C>ACCESS_AUD</C>, "The Audience (AUD) tag of your Access application.", "Leave empty", "Required to lock /app"],
                [<C>AI_GATEWAY_ID</C>, "Routes model calls through this AI Gateway. Empty uses one called default.", "Optional", "Optional"],
                [<C>GITHUB_TOKEN</C>, "Read-only token for installing skills; lifts GitHub's anonymous rate limit. Only sent to GitHub.", "Optional", "Optional secret"],
              ]}
            />
            <p>
              Model choices are plain settings in <C>cloudflare.config.ts</C>, not secrets:
            </p>
            <Table
              keyColumn
              head={["Name", "What it does"]}
              rows={[
                [<C>MODEL</C>, "The main chat model."],
                [<C>BACKGROUND_MODEL</C>, "A cheap model for routines and the webhook gatekeeper. Empty uses MODEL."],
                [<C>FALLBACK_MODEL</C>, "A Workers AI model a turn retries on if the main model fails."],
                [<C>QUICK_ACTION_ENGINE</C>, "kitesurf (cheaper, the default) or chromium for quick page reads."],
              ]}
            />
            <Note>
              <b>No AI provider keys are needed.</b> <C>@cf/…</C> models run on Workers AI and bill to your Cloudflare account. To use a model like{" "}
              <C>anthropic/…</C> or <C>openai/…</C>, set it as <C>MODEL</C> and either store that provider's key in your AI Gateway or use its Unified Billing. Keys stay in
              the gateway, never in Kestrel.
            </Note>
          </Section>

          <Section id="bridge" n={3} title="Local CLI bridge (pnpm bridge)">
            <p>
              The bridge is a small Node program that lets bots hand heavy work (coding, research, long requests) to the <C>claude</C>, <C>codex</C> or <C>gemini</C> CLI
              you're already signed in to, so it runs on your subscription at no extra API cost.
            </p>
            <ul>
              <li>
                <b>Outbound only.</b> It opens one WebSocket from your machine to your Kestrel URL, authenticated with <C>BRIDGE_SECRET</C>. Nothing listens on a local port,
                so there is no port forwarding or tunnel to set up.
              </li>
              <li>
                <b>Finds your CLIs on PATH.</b> On Windows it honours <C>PATHEXT</C>, so npm's <C>claude.cmd</C>-style shims work, and it spawns them hidden.
              </li>
              <li>
                <b>Isolated runs.</b> Each task runs in a fresh temp folder that is deleted afterwards, and the prompt goes in over stdin. It strips API-key variables from the
                CLI's environment so your subscription is used (set <C>KESTREL_KEEP_API_KEYS=1</C> to keep them).
              </li>
              <li>
                <b>Automatic fallback.</b> If the laptop sleeps or the bridge disconnects, the bot does the work on the cloud model instead, and the bridge reconnects with
                backoff when it's back.
              </li>
            </ul>
            <p>For a local run (next to <C>pnpm dev</C>):</p>
            <CodeBlock code={"KESTREL_URL=http://localhost:3000 \\\nKESTREL_USER=demo \\\nBRIDGE_SECRET=<same as .dev.vars> \\\npnpm bridge"} label="macOS / Linux" />
            <CodeBlock
              code={'$env:KESTREL_URL="http://localhost:3000"; $env:KESTREL_USER="demo"; $env:BRIDGE_SECRET="<same as .dev.vars>"; pnpm bridge'}
              label="Windows (PowerShell)"
            />
            <p>
              For a deployed Kestrel, use your Worker's URL and set <C>KESTREL_USER</C> to the email you sign in to Access with. Then open a bot's settings and turn on{" "}
              <b>Prefer my local CLI</b>. Running the CLI is set to <i>ask first</i> by default, so you approve each run until you change that rule.
            </p>
          </Section>

          <Section id="deploy" n={4} title="Deploy 24/7 on Cloudflare ($5/mo) + Cloudflare Access">
            <p>
              This runs Kestrel on your own account, always on. Durable Objects keep each bot's chat, <C>/workspace</C> and rules; Browser Run gives it a real browser with Live
              View; code runs in Dynamic Workers. The free Workers plan's daily limits are too tight for bots that run all day, so subscribe to <b>Workers Paid</b> first.
            </p>
            <Table
              head={["What", "Cost"]}
              rows={[
                ["Workers Paid plan (includes a monthly usage allowance)", "$5/mo"],
                ["Cloudflare Access, Zero Trust free plan (up to 50 users)", "$0"],
                ["Local CLI bridge while your laptop is awake", "$0 extra"],
                ["Background model for schedules and webhooks while it sleeps", "Usually pennies/mo"],
                ["Heavy model or browser use beyond the allowance", "Billed by use"],
              ]}
            />
            <Step n={1} title="Sign in and, optionally, create an AI Gateway">
              <CodeBlock code={"npx cf auth login\nnpx cf ai-gateway gateways create --id kestrel"} label="terminal" />
              <p>
                If you created the gateway, set <C>AI_GATEWAY_ID</C> to <C>"kestrel"</C> in <C>cloudflare.config.ts</C>. Skip this to use the default gateway.
              </p>
            </Step>
            <Step n={2} title="Put your production secrets in a file">
              <CodeBlock code={"BRIDGE_SECRET=<a new long random string>\n# GITHUB_TOKEN=<optional, read-only>"} label=".dev.vars.production" />
              <p>This file is git-ignored. Use a different secret from your local one.</p>
            </Step>
            <Step n={3} title="Deploy">
              <CodeBlock code="npx cf deploy --secrets-file .dev.vars.production" label="terminal" />
              <p>
                This builds and uploads the Worker named <C>kestrel</C>, with the secrets, and prints its URL. Until step 5 is done, anyone with that URL can use{" "}
                <C>/app</C>, so finish locking it before you share it.
              </p>
            </Step>
            <Step n={4} title="Lock /app, /agents and /api with Cloudflare Access">
              <p>
                Use a <b>self-hosted Access application on a public hostname</b>, not the Worker-level Access switch: that switch locks the whole Worker, including the
                landing page and <C>/demo</C>. A self-hosted app needs a hostname on a domain in your account, so first add one under{" "}
                <b>Workers → kestrel → Settings → Domains & Routes</b> (for example <C>kestrel.yourdomain.com</C>).
              </p>
              <ol>
                <li>
                  In <b>Zero Trust → Access → Applications</b>, add a <b>Self-hosted</b> application.
                </li>
                <li>
                  Add three public hostnames on that domain, with the paths <C>app</C>, <C>agents</C> and <C>api</C>. Access also covers everything under each path.
                </li>
                <li>Add an Allow policy that includes your email (or your team's emails).</li>
                <li>
                  Add a second self-hosted application for the paths <C>api/bridge</C> and <C>api/hooks</C> with a <b>Bypass</b> policy for everyone. The bridge and
                  webhook senders can't sign in to Access; Kestrel checks <C>BRIDGE_SECRET</C> and each bot's own webhook token instead. The more specific paths win.
                </li>
              </ol>
            </Step>
            <Step n={5} title="Turn on Access checks in Kestrel">
              <p>
                Copy your team domain and the application's <b>AUD tag</b> into <C>ACCESS_TEAM_DOMAIN</C> and <C>ACCESS_AUD</C> in <C>cloudflare.config.ts</C>, then deploy
                again. From then on, Kestrel checks every request's Access token, and each signed-in email gets its own bots.
              </p>
              <CodeBlock code="npx cf deploy --secrets-file .dev.vars.production" label="terminal" />
            </Step>
          </Section>

          <Section id="demo" n={5} title="Host your own public demo for $0">
            <p>
              The landing page and <C>/demo</C> run entirely in the browser, so you can host them free on <b>Cloudflare Pages</b>, with no Worker and no Cloudflare
              credentials.
            </p>
            <CodeBlock code="pnpm run build:static" label="terminal" />
            <p>In your Pages project, connect the GitHub repo and use:</p>
            <Table
              head={["Setting", "Value"]}
              rows={[
                ["Build command", <C>pnpm run build:static</C>],
                ["Build output directory", <C>dist-static</C>],
                ["Environment variable", <C>NODE_VERSION=22</C>],
                ["Optional: custom domain", <><C>VITE_SITE_URL=https://your.domain</C> (for link previews)</>],
              ]}
            />
            <p>
              <C>/app</C> redirects to <C>/demo</C> there, because the real workbench needs the Worker. Pages serves the app for every other route, so refreshing{" "}
              <C>/demo</C> or <C>/docs</C> works.
            </p>
          </Section>

          <Section id="how" n={6} title="How Kestrel works">
            <Feature title="Live browser takeover">
              Each bot has its own Chromium session. When a site asks for a login, the bot stops with <b>Needs sign-in</b> and the Browser tab opens in Live View. You sign
              in yourself, press <b>I'm done</b>, and the bot carries on from the signed-in page. Your password never reaches the model.
            </Feature>
            <Feature title="/workspace files">
              Every bot has a private <C>/workspace</C> folder stored in its Durable Object. Reports, downloads and scripts it writes appear in the Workspace tab, and finished
              results show up under Artifacts.
            </Feature>
            <Feature title="Mission Board">
              One board across all your bots, with Queued, Working, Needs attention and Completed columns, so you can see at a glance which bot is waiting on you.
            </Feature>
            <Feature title="Schedules, webhooks and the gatekeeper">
              Bots can run on a schedule or wake from their own webhook URL. A cheap background model reads each event first and answers <C>IGNORE</C> or <C>WAKE</C>, so
              the main model only runs when there's real work. Scheduled runs can never do anything set to <i>ask first</i>.
            </Feature>
            <Feature title="Permissions">
              For each kind of action you choose <i>allow</i>, <i>ask first</i> or <i>block</i>. Ask first pauses the bot on an Approval Card. Every turn has a step
              limit, and a loop guard stops repeated tool calls.
            </Feature>
            <Feature title="Commit-pinned GitHub skills">
              Skills are read-only instructions you add from a GitHub URL, an <C>npx skills add …</C> line or a site's <C>/.well-known/agent-skills/index.json</C>. Each is
              pinned to an exact commit so it can't change under you, and Kestrel never runs a skill's scripts.
            </Feature>
            <p className="pt-2">
              Something unclear?{" "}
              <a href={`${REPO_URL}/issues`} target="_blank" rel="noreferrer">
                Open an issue
              </a>{" "}
              or read the{" "}
              <a href={REPO_URL} target="_blank" rel="noreferrer">
                README on GitHub
              </a>
              .
            </p>
          </Section>
        </main>
      </div>

      <footer className="border-t border-divider">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-3 px-6 py-6 font-mono text-[11px] text-muted">
          <span>MIT licensed. Prices are Cloudflare's and can change; check their pricing pages.</span>
          <a {...linkProps("/")} className="hover:text-ink">
            ← back to kestrel
          </a>
        </div>
      </footer>
    </div>
  )
}

/** The section whose heading was last scrolled past the top bar. */
function useActiveSection(ids: readonly string[]) {
  const [active, setActive] = useState<string>(ids[0])
  useEffect(() => {
    const update = () => {
      let current = ids[0]
      for (const id of ids) {
        const el = document.getElementById(id)
        if (el && el.getBoundingClientRect().top <= 140) current = id
      }
      // At the very bottom, the last section counts even if its heading is lower.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) current = ids[ids.length - 1]
      setActive(current)
    }
    update()
    window.addEventListener("scroll", update, { passive: true })
    window.addEventListener("resize", update)
    return () => {
      window.removeEventListener("scroll", update)
      window.removeEventListener("resize", update)
    }
  }, [ids])
  return active
}

function Choice({ href, title, body, featured = false }: { href: string; title: string; body: string; featured?: boolean }) {
  return (
    <a
      href={href}
      className={cx(
        "group block rounded-2xl border p-5 transition-colors",
        featured ? "border-accent/50 bg-raised hover:border-accent" : "border-line bg-panel hover:border-line-focus",
      )}
    >
      <div className="flex items-center justify-between gap-3 text-[15px] font-semibold tracking-[-0.01em]">
        {title}
        <ArrowRight size={15} className="text-muted transition-transform group-hover:translate-x-0.5" />
      </div>
      <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-2">{body}</p>
    </a>
  )
}

function Section({ id, n, title, children }: { id: string; n: number; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-28 border-t border-divider pt-12 mt-14 lg:scroll-mt-20">
      <div className="font-mono text-[12px] text-accent-text">{String(n).padStart(2, "0")}</div>
      <h2 id={`${id}-title`} className="mt-2 font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.035em] sm:text-[32px]">
        {title}
      </h2>
      <div className="doc-body mt-5 space-y-4 text-[14.5px] leading-relaxed text-ink-2">{children}</div>
    </section>
  )
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div className="relative pt-2 pl-10">
      <span className="absolute top-2 left-0 flex size-7 items-center justify-center rounded-full border border-line bg-raised font-mono text-[12px] text-ink">{n}</span>
      <h3 className="pt-0.5 text-[15px] font-semibold text-ink">{title}</h3>
      <div className="mt-3 space-y-3">{children}</div>
    </div>
  )
}

function Feature({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-panel p-5">
      <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
      <p className="mt-1.5">{children}</p>
    </div>
  )
}

function Note({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-3 rounded-xl border border-accent/30 bg-accent/10 px-4 py-3 text-[13.5px]">
      <Info size={16} className="mt-0.5 shrink-0 text-accent-text" />
      <p>{children}</p>
    </div>
  )
}

/** `keyColumn` keeps the first column on one line; use it when that column is short code names. */
function Table({ head, rows, keyColumn = false }: { head: string[]; rows: ReactNode[][]; keyColumn?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full border-collapse text-left text-[13px]">
        <thead className="bg-panel text-ink">
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="border-b border-line px-4 py-2.5 font-semibold whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-divider last:border-0">
              {row.map((cell, j) => (
                <td
                  key={j}
                  className={cx(
                    "px-4 py-2.5 align-top",
                    j === 0 ? cx("text-ink", keyColumn && "whitespace-nowrap") : "text-ink-2",
                    j > 0 && j === row.length - 1 && !keyColumn && "whitespace-nowrap",
                  )}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Inline code. */
function C({ children }: { children: ReactNode }) {
  return <code className="rounded-md border border-line bg-raised px-1.5 py-px font-mono text-[0.86em] text-ink">{children}</code>
}

/** An in-page link. */
function A({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href}>{children}</a>
}
