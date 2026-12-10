import { useState } from "react"
import { ArrowRight, Check, ChevronDown, GitBranch as Github, Globe, Hand, KeyRound, LayoutGrid, Lock, Terminal } from "lucide-react"
import { linkProps } from "../lib/router"
import { StatusDot, cx } from "../lib/ui"
import { Grain } from "../lib/shaders"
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
      <Closing />
      <Footer />
    </div>
  )
}

function Wordmark() {
  return (
    <span className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.02em]">
      <KestrelMark />
      kestrel
    </span>
  )
}

/** A simple geometric bird in flight: two strokes. */
export function KestrelMark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect width="24" height="24" rx="6" fill="#EDEDED" />
      <path d="M5 13.5 10.5 9l2 3 6.5-4.5-4.5 8-2.5-3L5 13.5Z" fill="#0A0A0A" />
    </svg>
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
          <a {...linkProps("/app")} className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-md bg-ink px-3 font-medium text-canvas hover:bg-ink-hover">
            Open workbench
          </a>
        </nav>
      </div>
    </header>
  )
}

function Hero() {
  return (
    <div className="relative overflow-hidden">
    <Grain className="-top-14" shape="blob" fade="bottom" />
    <section className="relative z-10 mx-auto max-w-[1120px] px-6 pt-20 pb-12 text-center sm:pt-28">
      <div className="mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3 py-1 text-[12px] text-ink-2">
        <span className="size-1.5 rounded-full bg-dot-working" />
        Open source · runs on your Cloudflare account
      </div>
      <h1 className="mx-auto max-w-[14ch] text-[52px] leading-[0.98] font-semibold tracking-[-0.055em] sm:text-[80px]">
        ai teammates you can watch work
      </h1>
      <p className="mx-auto mt-6 max-w-[56ch] text-[17px] leading-relaxed text-ink-2">
        Kestrel gives each bot a job, a workspace and a real browser. You see every step, approve anything risky,
        and take the wheel when a site wants your password.
      </p>
      <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
        <a {...linkProps("/app")} className="inline-flex h-11 items-center gap-2 rounded-lg bg-ink px-5 text-[14px] font-medium text-canvas hover:bg-ink-hover">
          Open the workbench <ArrowRight size={16} />
        </a>
        <a href={REPO_URL} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-2 rounded-lg border border-line bg-panel px-5 text-[14px] font-medium hover:bg-hover">
          <Github size={16} /> Deploy your own
        </a>
      </div>
    </section>
    </div>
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
    <section className="mx-auto max-w-[1120px] px-6 pb-24">
      <div className="overflow-hidden rounded-2xl border border-line bg-panel shadow-[0_24px_64px_-40px_rgba(0,0,0,0.35)]">
        <div className="flex h-10 items-center gap-2 border-b border-divider px-4">
          <span className="size-2.5 rounded-full bg-line" />
          <span className="size-2.5 rounded-full bg-line" />
          <span className="size-2.5 rounded-full bg-line" />
          <span className="ml-3 font-mono text-[11.5px] text-muted">kestrel.example.workers.dev/app/bots/scout</span>
        </div>
        <div className="grid min-h-[420px] grid-cols-1 text-left md:grid-cols-[210px_1fr_1fr]">
          <div className="hidden border-r border-divider p-2 md:block">
            <div className="px-2 pt-1 pb-2 text-[11px] font-medium tracking-[0.04em] text-muted uppercase">Bots</div>
            {DEMO_BOTS.map((b, i) => (
              <div key={b.name} className={cx("flex items-start gap-2.5 rounded-lg px-2 py-2", i === 0 && "bg-hover")}>
                <StatusDot status={b.status} className="mt-1.5" />
                <div className="min-w-0">
                  <div className="text-[13px] font-medium">{b.name}</div>
                  <div className="truncate text-[11.5px] text-muted">{b.job}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="space-y-3 border-r border-divider p-4 text-[13px]">
            <div className="ml-auto w-fit max-w-[85%] rounded-xl bg-hover px-3 py-2">Check the three pricing pages and tell me what moved this week.</div>
            <DemoStep title="Read page" detail="acme.dev/pricing" note="Kitesurf · 1.2s" />
            <DemoStep title="Read page" detail="northwind.io/plans" note="Kitesurf · 0.9s" />
            <DemoStep title="Write file" detail="reports/pricing-dec-10.md" note="created" />
            <div className="rounded-xl border border-warn-line bg-warn-soft p-3">
              <div className="text-[12px] font-semibold text-ink">Needs approval · Run code</div>
              <div className="mt-1 font-mono text-[11.5px] text-ink-2">python diff_prices.py</div>
              <div className="mt-2.5 flex gap-2">
                <span className="rounded-md bg-ink px-2.5 py-1 text-[12px] font-medium text-canvas">Approve</span>
                <span className="rounded-md border border-line bg-panel px-2.5 py-1 text-[12px] font-medium">Deny</span>
              </div>
            </div>
          </div>
          <div className="hidden flex-col md:flex">
            <div className="flex h-9 items-center gap-2 border-b border-divider px-3 text-[12px] text-ink-2">
              <span className="size-1.5 rounded-full bg-dot-working" /> Driving the browser
              <span className="truncate font-mono text-[11px] text-muted">contoso.com/pricing</span>
            </div>
            <div className="flex-1 space-y-3 bg-canvas p-5">
              <div className="h-4 w-1/3 rounded bg-line" />
              <div className="grid grid-cols-3 gap-3">
                {["Starter", "Team", "Scale"].map((t, i) => (
                  <div key={t} className={cx("rounded-lg border bg-panel p-3", i === 1 ? "border-ink" : "border-line")}>
                    <div className="text-[11.5px] text-ink-2">{t}</div>
                    <div className="mt-1 text-[18px] font-semibold tracking-[-0.02em]">${[9, 29, 99][i]}</div>
                    <div className="mt-3 space-y-1.5">
                      <div className="h-1.5 rounded bg-line" />
                      <div className="h-1.5 w-2/3 rounded bg-line" />
                    </div>
                  </div>
                ))}
              </div>
              <div className="h-24 rounded-lg border border-line bg-panel" />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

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
      <div className="text-[12px] font-medium tracking-[0.04em] text-muted uppercase">{kicker}</div>
      <h2 className="mt-3 text-[36px] leading-[1.02] font-semibold tracking-[-0.045em] sm:text-[48px]">{title}</h2>
      {children && <p className="mt-4 text-[16px] leading-relaxed text-ink-2">{children}</p>}
    </div>
  )
}

function Jobs() {
  const jobs = [
    { name: "Researcher", job: "Reads the web, saves sources to its workspace, writes the brief." },
    { name: "Watcher", job: "Checks a page every hour and only wakes when something changed." },
    { name: "Inbox runner", job: "Gets webhooks from your tools and acts on the ones that matter." },
    { name: "Builder", job: "Writes and runs code in a sandbox. Every file shows up as an artifact." },
  ]
  return (
    <section className="border-t border-divider">
      <div className="mx-auto max-w-[1120px] px-6 py-24">
        <SectionHead kicker="Teammates" title="give each bot a job">
          A bot is a name, a job description and a set of rules. It keeps its own files, memory, schedule and browser
          session, so it gets better at the one thing you hired it for.
        </SectionHead>
        <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {jobs.map((j) => (
            <div key={j.name} className="rounded-xl border border-line bg-panel p-5">
              <div className="text-[15px] font-semibold tracking-[-0.01em]">{j.name}</div>
              <p className="mt-2 text-[13.5px] leading-relaxed text-ink-2">{j.job}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function Safety() {
  const items = [
    { icon: Lock, title: "Allow, ask first, or block", body: "Set a rule for each kind of action: files, code, web, browser, local CLI. Ask first pauses on an Approval Card." },
    { icon: Hand, title: "You sign in, not the bot", body: "When a site needs a login, the bot stops and hands you the live browser. Your password never reaches the model." },
    { icon: LayoutGrid, title: "One board for everything", body: "The Mission Board shows what every bot is doing, what is queued and what is waiting for you." },
    { icon: Globe, title: "Loops get caught", body: "A loop guard stops a bot that repeats the same step or bounces between two, and every turn has a step limit." },
  ]
  return (
    <section className="border-t border-divider bg-panel">
      <div className="mx-auto max-w-[1120px] px-6 py-24">
        <SectionHead kicker="Control" title="autonomy with a hand on the brake" />
        <div className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2">
          {items.map(({ icon: Icon, title, body }) => (
            <div key={title} className="flex gap-4">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas">
                <Icon size={16} />
              </div>
              <div>
                <div className="text-[15px] font-semibold tracking-[-0.01em]">{title}</div>
                <p className="mt-1.5 text-[14px] leading-relaxed text-ink-2">{body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function BringYourAI() {
  return (
    <section className="border-t border-divider">
      <div className="mx-auto grid max-w-[1120px] items-center gap-12 px-6 py-24 lg:grid-cols-2">
        <SectionHead kicker="Local bridge" title="bring the ai you already pay for">
          Run the bridge on your laptop and heavy work goes to the claude, codex or gemini CLI you are already signed in
          to. It runs in a throwaway folder and streams back live. When your laptop is asleep, the cloud model takes over.
        </SectionHead>
        <div className="overflow-hidden rounded-xl border border-line bg-code font-mono text-[12.5px] leading-[1.7] text-ink-2">
          <div className="flex items-center gap-2 border-b border-line px-4 py-2.5 text-[11.5px] text-muted">
            <Terminal size={13} /> your machine
          </div>
          <pre className="overflow-x-auto px-4 py-4">
            <span className="text-muted">$ </span>BRIDGE_SECRET=… pnpm bridge{"\n"}
            <span className="text-muted">found </span>claude, codex{"\n"}
            <span className="text-muted">connected </span>to kestrel as you{"\n"}
            <span className="text-dot-working">ready </span>waiting for work
          </pre>
        </div>
      </div>
    </section>
  )
}

function HowItWorks() {
  const steps = [
    { title: "Deploy to your account", body: "One Worker, two Durable Objects. Your data stays in your Cloudflare account." },
    { title: "Hire a bot", body: "Name it, give it a job, and set what it may do on its own." },
    { title: "Give it work", body: "Chat with it, put it on a schedule, or point a webhook at it." },
    { title: "Watch and steer", body: "Follow each step, approve the risky ones, and take over the browser when needed." },
  ]
  return (
    <section id="how" className="border-t border-divider bg-panel">
      <div className="mx-auto max-w-[1120px] px-6 py-24">
        <SectionHead kicker="How it works" title="four steps, no glue code" />
        <ol className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.title} className="rounded-xl border border-line bg-canvas p-5">
              <div className="font-mono text-[12px] text-muted">0{i + 1}</div>
              <div className="mt-3 text-[15px] font-semibold tracking-[-0.01em]">{s.title}</div>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-2">{s.body}</p>
            </li>
          ))}
        </ol>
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

function Closing() {
  return (
    <section className="relative overflow-hidden border-t border-divider">
      <Grain shape="wave" fade="edges" />
      <div className="relative z-10 mx-auto max-w-[1120px] px-6 py-28 text-center">
        <h2 className="mx-auto max-w-[16ch] text-[44px] leading-[1] font-semibold tracking-[-0.05em] sm:text-[64px]">hire your first bot in a minute</h2>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <a {...linkProps("/app")} className="inline-flex h-11 items-center gap-2 rounded-lg bg-ink px-5 text-[14px] font-medium text-canvas hover:bg-ink-hover">
            Open the workbench <ArrowRight size={16} />
          </a>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-2 rounded-lg border border-line bg-panel px-5 text-[14px] font-medium hover:bg-hover">
            <KeyRound size={16} /> Self-host guide
          </a>
        </div>
      </div>
    </section>
  )
}

function Footer() {
  return (
    <footer className="border-t border-divider">
      <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-4 px-6 py-8 text-[12.5px] text-muted">
        <Wordmark />
        <span>
          MIT licensed. Architecture inspired by{" "}
          <a className="underline underline-offset-2 hover:text-ink" href="https://github.com/fayazara/coworkers" target="_blank" rel="noreferrer">
            fayazara/coworkers
          </a>
          .
        </span>
      </div>
    </footer>
  )
}
