import { useState } from "react"
import { ArrowRight, Check, ChevronDown, Cloud, Eye, FileText, GitBranch as Github, Globe, Hand, KeyRound, Laptop, LayoutGrid, Lock, MessageSquare, Terminal, UserPlus } from "lucide-react"
import { linkProps } from "../lib/router"
import { cx } from "../lib/ui"
import { Wordmark } from "./Brand"
import { BotAvatar } from "./BotAvatar"
import { DitherEdge, Engraving, useImageAvailable } from "./Engraving"
import type { BotStatus } from "@/shared/protocol"

const REPO_URL = "https://github.com/sumitttt4/Kestrel"

export function Landing() {
  return (
    <div className="min-h-full bg-canvas text-ink">
      <Nav />
      <Hero />
      <ProductWindow />
      <Jobs />
      <Safety />
      <BringYourAI />
      <HowItWorks />
      <Faq />
      <Footer />
    </div>
  )
}


function Nav() {
  return (
    <header className="sticky top-0 z-20 border-b border-divider bg-canvas">
      <div className="mx-auto flex h-14 max-w-[1120px] items-center justify-between px-6">
        <Wordmark />
        <nav className="flex items-center gap-1 text-[13px]">
          <a href="#how" className="hidden rounded-md px-3 py-1.5 text-ink-2 hover:text-ink sm:block">How it works</a>
          <a href="#faq" className="hidden rounded-md px-3 py-1.5 text-ink-2 hover:text-ink sm:block">FAQ</a>
          <a href={REPO_URL} className="rounded-md px-3 py-1.5 text-ink-2 hover:text-ink" target="_blank" rel="noreferrer">
            GitHub
          </a>
          <a {...linkProps("/app")} className="hidden rounded-md px-3 py-1.5 text-ink-2 hover:text-ink md:block">
            Sign in
          </a>
          <a {...linkProps("/demo")} className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-md px-3 font-semibold whitespace-nowrap transition-colors duration-150 bg-accent text-on-accent hover:bg-accent-hover">
            Try live demo
          </a>
        </nav>
      </div>
    </header>
  )
}

// Halftone engravings, recoloured into a blue duotone at full size (see Engraving).
// `sky` is the luminance of each picture's flat backdrop.
const HERO_ART = { src: "/art/statue.jpg", sky: 0.737, alt: "An engraved Roman statue sitting on a bench, working on a laptop" }
const FOOTER_ART = { src: "/art/aqueduct.jpg", sky: 0.353, alt: "An engraved Roman aqueduct carrying network cables into a server rack" }

function Hero() {
  const art = useImageAvailable(HERO_ART.src)
  const split = art === true
  return (
    <section className="relative overflow-hidden bg-brand text-white">
      {split && (
        <Engraving
          {...HERO_ART}
          className="pointer-events-none absolute bottom-0 left-0 hidden h-full w-auto max-w-none [mask-image:linear-gradient(to_right,black_50%,transparent_92%)] lg:block"
        />
      )}
      <div className={cx("relative mx-auto max-w-[1120px] px-6 pt-20 pb-28 sm:pt-24", split ? "lg:grid lg:min-h-[640px] lg:grid-cols-2 lg:items-center lg:pt-16 lg:pb-32 xl:min-h-[700px]" : "text-center")}>
        <div className={cx(split ? "text-center lg:col-start-2 lg:text-left" : "mx-auto max-w-[760px]")}>
          <div className="mb-6 text-[12px] font-semibold tracking-[0.12em] text-white/75 uppercase">Open source · runs on your Cloudflare account</div>
          <h1 className={cx("mx-auto max-w-[14ch] font-display text-[52px] leading-[0.98] font-semibold tracking-[-0.055em] sm:text-[76px]", split && "lg:mx-0 lg:max-w-[11ch] lg:text-[72px]")}>
            ai teammates you can <span className="text-brand-ink">watch</span> work
          </h1>
          <p className={cx("mx-auto mt-6 max-w-[50ch] text-[17px] leading-relaxed text-white/80", split && "lg:mx-0")}>
            Kestrel gives each bot a job, a workspace and a real browser. You see every step, approve anything risky,
            and take the wheel when a site wants your password.
          </p>
          <div className={cx("mt-9 flex flex-wrap items-center justify-center gap-3", split && "lg:justify-start")}>
            <a {...linkProps("/demo")} className="inline-flex h-12 items-center gap-2 rounded-xl bg-white px-6 text-[15px] font-semibold text-brand transition-colors duration-150 hover:bg-brand-ink">
              Try live demo <ArrowRight size={16} />
            </a>
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/30 px-5 text-[15px] font-medium text-white transition-colors duration-150 hover:bg-white/10">
              <Github size={16} /> Deploy your own
            </a>
          </div>
          <ul className={cx("mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-[13.5px] text-white/80", split && "lg:justify-start")}>
            {["Your Cloudflare account", "Approve anything risky", "Bring your own CLI"].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <Check size={14} /> {t}
              </li>
            ))}
          </ul>
        </div>
      </div>
      {split && <Engraving {...HERO_ART} className="pointer-events-none -mt-16 block h-[300px] w-full object-cover object-left sm:h-[380px] lg:hidden" />}
      <DitherEdge to="bottom" className="absolute bottom-0 left-0 h-14" />
    </section>
  )
}

// ── Live product window ──────────────────────────────────────────────────

const DEMO_BOTS: { name: string; job: string; status: BotStatus }[] = [
  { name: "Scout", job: "Pricing changes at 3 competitors", status: "working" },
  { name: "Ledger", job: "Waiting for your sign-in", status: "needs_login" },
  { name: "Triage", job: "Every 15 min · webhook on", status: "scheduled" },
  { name: "Docs", job: "Done 4 min ago", status: "idle" },
]

function ProductWindow() {
  return (
    <section className="relative mx-auto max-w-[1120px] px-6 pt-20 pb-24">
      <div className="mb-10 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="max-w-[560px]">
          <div className="text-[12px] font-semibold tracking-[0.06em] text-accent-text uppercase">The workbench</div>
          <h2 className="mt-3 font-display text-[36px] leading-[1.02] font-semibold tracking-[-0.045em] sm:text-[48px]">every step, in the open</h2>
        </div>
        <p className="max-w-[40ch] text-[15px] leading-relaxed text-ink-2 md:text-right">
          Chat on the left, the bot&apos;s own browser on the right. Nothing happens off screen.
        </p>
      </div>

      <div className="relative">
        <div className="overflow-hidden rounded-2xl border border-line bg-panel shadow-[0_40px_120px_-70px_var(--color-accent)] ring-1 ring-accent/15">
          <div className="flex h-10 items-center gap-2 border-b border-divider px-4">
            <span className="size-2.5 rounded-full bg-line" />
            <span className="size-2.5 rounded-full bg-line" />
            <span className="size-2.5 rounded-full bg-line" />
            <span className="ml-3 truncate font-mono text-[11.5px] text-muted">kestrel.example.workers.dev/app/bots/scout</span>
            <span className="ml-auto hidden items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-2.5 py-0.5 text-[11px] font-medium text-accent-text sm:flex">
              <span className="size-1.5 rounded-full bg-dot-working" /> 2 bots working
            </span>
          </div>
          <div className="grid min-h-[460px] grid-cols-1 text-left md:grid-cols-[210px_1fr_1.1fr]">
            <div className="hidden border-r border-divider p-2 md:block">
              <div className="px-2 pt-1 pb-2 text-[11px] font-medium tracking-[0.04em] text-muted uppercase">Bots</div>
              {DEMO_BOTS.map((b, i) => (
                <div key={b.name} className={cx("relative flex items-start gap-2.5 rounded-lg px-2 py-2", i === 0 && "bg-hover before:absolute before:inset-y-2 before:-left-2 before:w-0.5 before:rounded-full before:bg-accent")}>
                  <BotAvatar id={b.name.toLowerCase()} size={26} status={b.status} />
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium">{b.name}</div>
                    <div className="truncate text-[11.5px] text-muted">{b.job}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col border-r border-divider p-4 text-[13px]">
              <div className="space-y-3">
                <div className="ml-auto w-fit max-w-[85%] rounded-xl bg-hover px-3 py-2">Check the three pricing pages and tell me what moved this week.</div>
                <DemoStep title="Read page" detail="acme.dev/pricing" note="Kitesurf · 1.2s" />
                <DemoStep title="Read page" detail="northwind.io/plans" note="Kitesurf · 0.9s" />
                <DemoStep title="Write file" detail="reports/pricing-dec-10.md" note="created" />
                <div className="rounded-xl border border-warn-line bg-warn-soft p-3">
                  <div className="text-[12px] font-semibold text-ink">Needs approval · Run code</div>
                  <div className="mt-1 font-mono text-[11.5px] text-ink-2">python diff_prices.py</div>
                  <div className="mt-2.5 flex gap-2">
                    <span className="rounded-md bg-accent px-2.5 py-1 text-[12px] font-medium text-on-accent">Approve</span>
                    <span className="rounded-md border border-line bg-panel px-2.5 py-1 text-[12px] font-medium">Deny</span>
                  </div>
                </div>
                <div className="flex gap-2.5">
                  <BotAvatar id="scout" size={22} />
                  <div className="min-w-0 rounded-xl border border-line bg-raised px-3 py-2 text-[12.5px] leading-relaxed text-ink-2">
                    <span className="text-ink">Contoso raised Team from $25 to $29.</span> Acme and Northwind didn&apos;t change. Report saved.
                    <div className="mt-2 flex w-fit items-center gap-1.5 rounded-md border border-line bg-panel px-2 py-1 font-mono text-[11px] text-ink-2">
                      <LayoutGrid size={11} className="text-accent-text" /> pricing-dec-10.md
                    </div>
                  </div>
                </div>
              </div>
              <div className="mt-auto flex items-center gap-2 rounded-xl border border-line bg-raised px-3 py-2 pt-2 text-[12.5px] text-muted">
                Message Scout…
                <span className="ml-auto grid size-6 place-items-center rounded-md bg-accent text-on-accent">
                  <ArrowRight size={12} />
                </span>
              </div>
            </div>

            <div className="hidden flex-col md:flex">
              <div className="flex h-9 items-center gap-2 border-b border-divider px-3 text-[12px] text-ink-2">
                <span className="size-1.5 rounded-full bg-dot-working" /> Driving the browser
                <span className="truncate font-mono text-[11px] text-muted">contoso.com/pricing</span>
                <span className="ml-auto flex items-center gap-1 rounded-md border border-line px-2 py-0.5 text-[11px] text-ink-2">
                  <Hand size={11} /> Take over
                </span>
              </div>
              <div className="flex-1 bg-canvas p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[12px] font-semibold">
                    <span className="size-3 rounded-sm bg-tint-steel/70" /> contoso
                  </div>
                  <div className="flex gap-3 text-[10.5px] text-muted">
                    <span>Product</span>
                    <span className="text-ink-2">Pricing</span>
                    <span>Docs</span>
                  </div>
                </div>
                <div className="mt-6 text-center">
                  <div className="font-display text-[20px] font-semibold tracking-[-0.03em]">Simple pricing</div>
                  <div className="mt-1 text-[11px] text-muted">Monthly, cancel any time.</div>
                </div>
                <div className="mt-5 grid grid-cols-3 gap-2.5">
                  {PLANS.map((p) => (
                    <div key={p.name} className={cx("relative rounded-lg border p-3", p.changed ? "border-accent/70 bg-accent/[0.07]" : "border-line bg-panel")}>
                      {p.changed && <span className="absolute -top-2 right-2 rounded-full bg-accent px-1.5 py-px text-[9.5px] font-semibold text-on-accent">changed</span>}
                      <div className="text-[11px] text-ink-2">{p.name}</div>
                      <div className="mt-1 flex items-baseline gap-1.5">
                        <span className={cx("text-[18px] font-semibold tracking-[-0.02em]", p.changed && "text-accent-text")}>${p.price}</span>
                        {p.was && <span className="text-[11px] text-muted line-through">${p.was}</span>}
                      </div>
                      <ul className="mt-2.5 space-y-1 text-[10.5px] text-muted">
                        {p.features.map((f) => (
                          <li key={f} className="flex items-center gap-1">
                            <Check size={9} className="shrink-0" /> {f}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex items-center gap-2 rounded-lg border border-dashed border-accent/40 px-3 py-2 text-[11px] text-ink-2">
                  <Eye size={12} className="text-accent-text" /> Scout is reading the Team plan
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-10 grid gap-6 sm:grid-cols-3">
        {[
          { icon: Eye, title: "See every step", body: "Each page read, file written and command run shows up as it happens." },
          { icon: Hand, title: "Approve the risky ones", body: "Anything you mark ask-first waits for your click before it runs." },
          { icon: KeyRound, title: "Take the wheel", body: "When a site wants your password, you type it in the live browser, not the bot." },
        ].map(({ icon: Icon, title, body }) => (
          <div key={title} className="flex gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent-text">
              <Icon size={15} />
            </span>
            <div>
              <div className="text-[14px] font-medium">{title}</div>
              <div className="mt-1 text-[13px] leading-relaxed text-ink-2">{body}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

const PLANS = [
  { name: "Starter", price: 9, features: ["1 seat", "Email support"] },
  { name: "Team", price: 29, was: 25, changed: true, features: ["5 seats", "SSO"] },
  { name: "Scale", price: 99, features: ["Unlimited", "Audit log"] },
]

function DemoStep({ title, detail, note }: { title: string; detail: string; note: string }) {
  return (
    <div className="flex items-center gap-2 text-[12.5px]">
      <Check size={13} className="text-dot-working" />
      <span className="font-medium">{title}</span>
      <span className="truncate font-mono text-[11.5px] text-ink-2">{detail}</span>
      <span className="ml-auto shrink-0 text-[11.5px] text-muted">{note}</span>
    </div>
  )
}

// ── Sections ─────────────────────────────────────────────────────────────

function SectionHead({ kicker, title, children }: { kicker: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-[640px]">
      <div className="text-[12px] font-semibold tracking-[0.06em] text-accent-text uppercase">{kicker}</div>
      <h2 className="mt-3 font-display text-[36px] leading-[1.02] font-semibold tracking-[-0.045em] sm:text-[48px]">{title}</h2>
      {children && <p className="mt-4 text-[16px] leading-relaxed text-ink-2">{children}</p>}
    </div>
  )
}

function Jobs() {
  return (
    <section className="border-t border-divider">
      <div className="mx-auto max-w-[1120px] px-6 py-24">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <SectionHead kicker="Teammates" title="give each bot a job" />
          <p className="max-w-[44ch] text-[15px] leading-relaxed text-ink-2 md:text-right">
            A bot is a name, a job and a set of rules. It keeps its own files, memory, schedule and browser, so it gets
            better at the one thing you hired it for.
          </p>
        </div>
        <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <JobCard id="scout" name="Researcher" job="Reads the web, saves sources, writes the brief.">
            {["acme.dev/pricing", "northwind.io/plans", "contoso.com/pricing"].map((u, i) => (
              <div key={u} className="flex items-center gap-2">
                <span className={cx("size-1.5 rounded-full", ["bg-tint-sky", "bg-tint-teal", "bg-tint-azure"][i])} />
                <span className="truncate font-mono text-[11px] text-ink-2">{u}</span>
              </div>
            ))}
            <div className="flex items-center gap-1.5 pt-1 text-[11px] text-accent-text">
              <FileText size={11} /> brief.md written
            </div>
          </JobCard>
          <JobCard id="watcher" name="Watcher" job="Checks a page every hour, wakes only on a change.">
            <div className="flex h-10 items-end gap-[3px]">
              {Array.from({ length: 22 }, (_, i) => (
                <span key={i} className={cx("flex-1 rounded-sm", i === 17 ? "h-full bg-accent" : "h-2 bg-line")} />
              ))}
            </div>
            <div className="flex justify-between text-[11px]">
              <span className="text-muted">22 checks</span>
              <span className="text-accent-text">1 change</span>
            </div>
          </JobCard>
          <JobCard id="triage" name="Inbox runner" job="Gets webhooks from your tools, acts on the ones that matter.">
            {[
              ["issue.labeled", "ignore"],
              ["deploy.failed", "wake"],
              ["star.created", "ignore"],
            ].map(([e, v]) => (
              <div key={e} className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-[11px] text-ink-2">{e}</span>
                <span className={cx("rounded px-1.5 py-px text-[10px] font-semibold uppercase", v === "wake" ? "bg-accent text-on-accent" : "bg-hover text-muted")}>{v}</span>
              </div>
            ))}
          </JobCard>
          <JobCard id="builder" name="Builder" job="Writes and runs code in a sandbox. Every file is an artifact.">
            {["src/", "  diff_prices.py", "  report.md", "tests/"].map((f) => (
              <div key={f} className="font-mono text-[11px] whitespace-pre text-ink-2">
                {f}
              </div>
            ))}
            <div className="flex items-center gap-1.5 pt-1 text-[11px] text-dot-working">
              <Check size={11} /> 3 tests passed
            </div>
          </JobCard>
        </div>
      </div>
    </section>
  )
}

function JobCard({ id, name, job, children }: { id: string; name: string; job: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col rounded-2xl border border-line bg-panel p-2 transition-colors duration-150 hover:border-line-strong">
      <div className="flex h-[136px] flex-col justify-center space-y-2 rounded-xl border border-divider bg-canvas p-3.5">{children}</div>
      <div className="flex items-start gap-3 px-3 pt-4 pb-3">
        <BotAvatar id={id} size={30} />
        <div>
          <div className="text-[15px] font-semibold tracking-[-0.01em]">{name}</div>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-2">{job}</p>
        </div>
      </div>
    </div>
  )
}

const RULES: { action: string; rule: "allow" | "ask" | "block" }[] = [
  { action: "Read web pages", rule: "allow" },
  { action: "Write files in /workspace", rule: "allow" },
  { action: "Run code", rule: "ask" },
  { action: "Submit forms in the browser", rule: "ask" },
  { action: "Delete files", rule: "block" },
]

function Safety() {
  const items = [
    { icon: Lock, title: "Allow, ask first, or block", body: "A rule for each kind of action. Ask first pauses on an Approval Card." },
    { icon: Hand, title: "You sign in, not the bot", body: "Logins happen in the live browser you control. Your password never reaches the model." },
    { icon: LayoutGrid, title: "One board for everything", body: "The Mission Board shows what every bot is doing and what waits for you." },
    { icon: Globe, title: "Loops get caught", body: "A loop guard stops repeated steps, and every turn has a step limit." },
  ]
  return (
    <section className="border-t border-divider bg-panel">
      <div className="mx-auto grid max-w-[1120px] items-center gap-14 px-6 py-24 lg:grid-cols-[1fr_1.05fr]">
        <div>
          <SectionHead kicker="Control" title="autonomy with a hand on the brake" />
          <div className="mt-10 grid gap-6 sm:grid-cols-2">
            {items.map(({ icon: Icon, title, body }) => (
              <div key={title}>
                <Icon size={16} className="text-accent-text" />
                <div className="mt-2.5 text-[14.5px] font-semibold tracking-[-0.01em]">{title}</div>
                <p className="mt-1 text-[13.5px] leading-relaxed text-ink-2">{body}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative">
          <div className="overflow-hidden rounded-2xl border border-line bg-canvas shadow-[0_40px_120px_-70px_var(--color-accent)]">
            <div className="flex items-center justify-between border-b border-divider px-4 py-3">
              <div className="flex items-center gap-2.5">
                <BotAvatar id="scout" size={22} />
                <span className="text-[13px] font-medium">Scout · Permissions</span>
              </div>
              <span className="font-mono text-[11px] text-muted">5 rules</span>
            </div>
            <div className="divide-y divide-divider">
              {RULES.map((r) => (
                <div key={r.action} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="text-[13px] text-ink">{r.action}</span>
                  <div className="flex rounded-lg border border-line bg-panel p-0.5 text-[11px] font-medium">
                    {(["allow", "ask", "block"] as const).map((o) => (
                      <span
                        key={o}
                        className={cx(
                          "rounded-md px-2 py-0.5",
                          r.rule !== o && "text-muted",
                          r.rule === o && o === "allow" && "bg-hover text-ink",
                          r.rule === o && o === "ask" && "bg-accent text-on-accent",
                          r.rule === o && o === "block" && "bg-danger-soft text-danger",
                        )}
                      >
                        {o === "ask" ? "ask first" : o}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="relative -mt-4 ml-auto w-[88%] rounded-xl border border-warn-line bg-raised p-3.5 shadow-[0_20px_40px_-20px_rgba(0,0,0,0.8)] sm:w-[78%]">
            <div className="flex items-center gap-2 text-[12px] font-semibold">
              <span className="size-1.5 rounded-full bg-dot-attention" /> Scout wants to run code
            </div>
            <div className="mt-1.5 font-mono text-[11.5px] text-ink-2">python diff_prices.py --since 7d</div>
            <div className="mt-3 flex gap-2">
              <span className="rounded-md bg-accent px-2.5 py-1 text-[12px] font-medium text-on-accent">Approve</span>
              <span className="rounded-md border border-line bg-panel px-2.5 py-1 text-[12px] font-medium">Deny</span>
              <span className="ml-auto self-center text-[11px] text-muted">rule: ask first</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function BringYourAI() {
  return (
    <section className="border-t border-divider">
      <div className="mx-auto grid max-w-[1120px] items-center gap-14 px-6 py-24 lg:grid-cols-2">
        <div>
          <SectionHead kicker="Local bridge" title="bring the ai you already pay for">
            Run the bridge on your laptop and heavy work goes to the CLI you are already signed in to. It runs in a
            throwaway folder and streams back live. When your laptop sleeps, the cloud model takes over.
          </SectionHead>
          <div className="mt-7 flex flex-wrap gap-2">
            {["claude", "codex", "gemini"].map((c) => (
              <span key={c} className="flex items-center gap-1.5 rounded-full border border-line bg-panel px-3 py-1 font-mono text-[12px] text-ink-2">
                <Terminal size={12} className="text-accent-text" /> {c}
              </span>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <FlowNode icon={Laptop} title="Your laptop" sub="claude · codex · gemini" />
            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] tracking-[0.06em] text-muted uppercase">outbound</span>
              <div className="flex items-center gap-1">
                {Array.from({ length: 6 }, (_, i) => (
                  <span key={i} className="size-1 rounded-full bg-accent" style={{ opacity: 0.35 + i * 0.13 }} />
                ))}
              </div>
              <span className="font-mono text-[10px] text-muted">wss</span>
            </div>
            <FlowNode icon={Cloud} title="Kestrel" sub="your Cloudflare account" accent />
          </div>
          <div className="overflow-hidden rounded-xl border border-line bg-code font-mono text-[12.5px] leading-[1.7] text-ink-2">
            <div className="flex items-center gap-2 border-b border-line px-4 py-2.5 text-[11.5px] text-muted">
              <Terminal size={13} /> your machine
            </div>
            <pre className="overflow-x-auto px-4 py-4">
              <span className="text-accent">$ </span>BRIDGE_SECRET=… pnpm bridge{"\n"}
              <span className="text-muted">found </span>claude, codex{"\n"}
              <span className="text-muted">connected </span>to kestrel as you{"\n"}
              <span className="text-dot-working">ready </span>waiting for work
            </pre>
          </div>
          <div className="flex items-center gap-2 px-1 text-[12px] text-muted">
            <span className="size-1.5 rounded-full bg-dot-scheduled" /> Laptop asleep? The cloud model answers instead.
          </div>
        </div>
      </div>
    </section>
  )
}

function FlowNode({ icon: Icon, title, sub, accent }: { icon: typeof Cloud; title: string; sub: string; accent?: boolean }) {
  return (
    <div className={cx("rounded-xl border p-3.5", accent ? "border-accent/50 bg-accent/[0.08]" : "border-line bg-panel")}>
      <Icon size={16} className={accent ? "text-accent-text" : "text-ink-2"} />
      <div className="mt-2 text-[13.5px] font-semibold">{title}</div>
      <div className="mt-0.5 truncate text-[11.5px] text-muted">{sub}</div>
    </div>
  )
}

function HowItWorks() {
  const steps = [
    { icon: Cloud, title: "Deploy to your account", body: "One Worker, two Durable Objects. Your data stays in your Cloudflare account." },
    { icon: UserPlus, title: "Hire a bot", body: "Name it, give it a job, and set what it may do on its own." },
    { icon: MessageSquare, title: "Give it work", body: "Chat with it, put it on a schedule, or point a webhook at it." },
    { icon: Eye, title: "Watch and steer", body: "Follow each step, approve the risky ones, take over the browser when needed." },
  ]
  return (
    <section id="how" className="border-t border-divider bg-panel">
      <div className="mx-auto max-w-[1120px] px-6 py-24">
        <div className="text-center">
          <div className="text-[12px] font-semibold tracking-[0.06em] text-accent-text uppercase">How it works</div>
          <h2 className="mt-3 font-display text-[36px] leading-[1.02] font-semibold tracking-[-0.045em] sm:text-[48px]">four steps, no glue code</h2>
        </div>
        <ol className="relative mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          <div aria-hidden className="absolute top-5 right-[12.5%] left-[12.5%] hidden h-px bg-[linear-gradient(to_right,var(--color-accent)_50%,transparent_50%)] bg-[length:8px_1px] opacity-60 lg:block" />
          {steps.map(({ icon: Icon, ...s }, i) => (
            <li key={s.title} className="relative text-center">
              <div className={cx("mx-auto grid size-10 place-items-center rounded-full border", i === 0 ? "border-accent bg-accent text-on-accent" : "border-accent/40 bg-canvas text-accent-text")}>
                <Icon size={16} />
              </div>
              <div className="mt-2 font-mono text-[11px] text-muted">step 0{i + 1}</div>
              <div className="mt-2 text-[15px] font-semibold tracking-[-0.01em]">{s.title}</div>
              <p className="mx-auto mt-1.5 max-w-[28ch] text-[13.5px] leading-relaxed text-ink-2">{s.body}</p>
            </li>
          ))}
        </ol>
        <div className="mt-14 flex justify-center">
          <a {...linkProps("/demo")} className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-5 text-[14px] font-semibold text-on-accent transition-colors duration-150 hover:bg-accent-hover">
            Try it in the live demo <ArrowRight size={15} />
          </a>
        </div>
      </div>
    </section>
  )
}

const FAQ = [
  { q: "Is it really open source?", a: "Yes, MIT licensed. You deploy it to your own Cloudflare account and own all of it." },
  { q: "Which models does it use?", a: "Any model behind Cloudflare AI Gateway or Workers AI, with a fallback model if the first one fails. A cheaper background model screens routines and webhooks." },
  { q: "Can a bot see my passwords?", a: "No. Sign-ins happen in a Live View of the browser that you control. The bot only gets the page after you hand it back." },
  { q: "What stops a bot from going rogue?", a: "Per-action rules, Approval Cards, a step limit per turn and a loop guard. Background runs can never do anything set to ask first." },
  { q: "Do skills run code on my account?", a: "No. Skills are read-only instructions pinned to an exact commit. Kestrel never executes skill scripts." },
  { q: "Do I need the local bridge?", a: "No. It is optional. Without it, every turn runs on the cloud model." },
]

function Faq() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <section id="faq" className="border-t border-divider">
      <div className="mx-auto grid max-w-[1120px] gap-12 px-6 py-24 lg:grid-cols-[1fr_1.4fr]">
        <SectionHead kicker="FAQ" title="questions, answered" />
        <div className="divide-y divide-divider border-y border-divider">
          {FAQ.map((item, i) => (
            <div key={item.q}>
              <button onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center justify-between gap-4 py-4 text-left text-[15px] font-medium" aria-expanded={open === i}>
                {item.q}
                <ChevronDown size={16} className={cx("shrink-0 text-muted transition-transform duration-200", open === i && "rotate-180")} />
              </button>
              {open === i && <p className="-mt-1 pb-4 text-[14px] leading-relaxed text-ink-2">{item.a}</p>}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/** The closing call to action and the footer, on a blue band with the aqueduct. */
function Footer() {
  const art = useImageAvailable(FOOTER_ART.src) === true
  return (
    <footer>
      <section className="relative overflow-hidden bg-brand text-white">
        <DitherEdge to="top" className="absolute top-0 left-0 z-10 h-14" />
        {art && (
          <Engraving
            {...FOOTER_ART}
            className="pointer-events-none absolute bottom-0 left-0 hidden h-full w-auto max-w-none [mask-image:linear-gradient(to_right,black_50%,transparent_95%)] lg:block"
          />
        )}
        <div className={cx("relative mx-auto max-w-[1120px] px-6 pt-32 pb-24", art ? "lg:grid lg:min-h-[560px] lg:grid-cols-2 lg:items-center" : "text-center")}>
          <div className={cx(art ? "text-center lg:col-start-2 lg:text-left" : "mx-auto max-w-[640px]")}>
            <h2 className={cx("mx-auto max-w-[14ch] font-display text-[44px] leading-[1] font-semibold tracking-[-0.05em] sm:text-[60px]", art && "lg:mx-0")}>
              hire your first bot in a minute
            </h2>
            <p className={cx("mx-auto mt-5 max-w-[42ch] text-[16px] leading-relaxed text-white/80", art && "lg:mx-0")}>
              Old plumbing, new work: one Worker and two Durable Objects on your own Cloudflare account.
            </p>
            <div className={cx("mt-8 flex flex-wrap justify-center gap-3", art && "lg:justify-start")}>
              <a {...linkProps("/demo")} className="inline-flex h-12 items-center gap-2 rounded-xl bg-white px-6 text-[15px] font-semibold text-brand transition-colors duration-150 hover:bg-brand-ink">
                Try live demo <ArrowRight size={16} />
              </a>
              <a href={`${REPO_URL}#run-it`} target="_blank" rel="noreferrer" className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/30 px-5 text-[15px] font-medium text-white transition-colors duration-150 hover:bg-white/10">
                <KeyRound size={16} /> Self-host guide
              </a>
            </div>
          </div>
        </div>
        {art && <Engraving {...FOOTER_ART} className="pointer-events-none block h-[220px] w-full object-cover object-left-bottom sm:h-[300px] lg:hidden" />}
      </section>
      <div className="bg-canvas">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-4 px-6 py-6 text-[12.5px] text-muted">
          <Wordmark className="text-ink" />
          <nav className="flex items-center gap-5">
            <a href="#how" className="hover:text-ink">How it works</a>
            <a href="#faq" className="hover:text-ink">FAQ</a>
            <a {...linkProps("/demo")} className="hover:text-ink">Demo</a>
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="hover:text-ink">GitHub</a>
          </nav>
          <span>
            MIT licensed. Architecture inspired by{" "}
            <a className="underline underline-offset-2 hover:text-ink" href="https://github.com/fayazara/coworkers" target="_blank" rel="noreferrer">
              fayazara/coworkers
            </a>
            .
          </span>
        </div>
      </div>
    </footer>
  )
}
