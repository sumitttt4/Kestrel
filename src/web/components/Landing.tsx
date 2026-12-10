import { useState } from "react"
import { ArrowRight, Check, ChevronDown, Eye, GitBranch as Github, Globe, Hand, Hammer, Inbox, KeyRound, LayoutGrid, Lock, Search, Terminal } from "lucide-react"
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
const HERO_ART = { src: "/art/statue.jpg", sky: 0.7215, alt: "An engraved Roman statue sitting on a bench, working on a laptop" }
const FOOTER_ART = { src: "/art/aqueduct.jpg", sky: 0.356, alt: "An engraved Roman aqueduct carrying network cables into a server rack" }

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
                <BotAvatar id={b.name.toLowerCase()} size={26} status={b.status} />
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
                  <div key={t} className={cx("rounded-lg border p-3", i === 1 ? "border-accent/60 bg-accent/[0.06]" : "border-line bg-panel")}>
                    <div className="text-[11.5px] text-ink-2">{t}</div>
                    <div className={cx("mt-1 text-[18px] font-semibold tracking-[-0.02em]", i === 1 && "text-accent-text")}>${[9, 29, 99][i]}</div>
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
      <div className="text-[12px] font-semibold tracking-[0.06em] text-accent-text uppercase">{kicker}</div>
      <h2 className="mt-3 font-display text-[36px] leading-[1.02] font-semibold tracking-[-0.045em] sm:text-[48px]">{title}</h2>
      {children && <p className="mt-4 text-[16px] leading-relaxed text-ink-2">{children}</p>}
    </div>
  )
}

function Jobs() {
  const jobs = [
    { name: "Researcher", icon: Search, tint: "bg-tint-sky/12 text-tint-sky", job: "Reads the web, saves sources to its workspace, writes the brief." },
    { name: "Watcher", icon: Eye, tint: "bg-tint-azure/12 text-tint-azure", job: "Checks a page every hour and only wakes when something changed." },
    { name: "Inbox runner", icon: Inbox, tint: "bg-tint-teal/12 text-tint-teal", job: "Gets webhooks from your tools and acts on the ones that matter." },
    { name: "Builder", icon: Hammer, tint: "bg-tint-sage/12 text-tint-sage", job: "Writes and runs code in a sandbox. Every file shows up as an artifact." },
  ]
  return (
    <section className="border-t border-divider">
      <div className="mx-auto max-w-[1120px] px-6 py-24">
        <SectionHead kicker="Teammates" title="give each bot a job">
          A bot is a name, a job description and a set of rules. It keeps its own files, memory, schedule and browser
          session, so it gets better at the one thing you hired it for.
        </SectionHead>
        <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {jobs.map(({ icon: Icon, ...j }) => (
            <div key={j.name} className="rounded-xl border border-line bg-panel p-5 transition-colors duration-150 hover:border-line-strong">
              <div className={cx("mb-4 flex size-9 items-center justify-center rounded-lg", j.tint)}>
                <Icon size={16} />
              </div>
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
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-accent/25 bg-accent/10 text-accent-text">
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
            <span className="text-accent">$ </span>BRIDGE_SECRET=… pnpm bridge{"\n"}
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
              <div className="font-mono text-[12px] font-medium text-accent-text">0{i + 1}</div>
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

/** The closing call to action and the footer, on a blue band with the aqueduct. */
function Footer() {
  const art = useImageAvailable(FOOTER_ART.src) === true
  return (
    <footer>
      <section className="relative overflow-hidden bg-brand text-white">
        <DitherEdge to="top" className="absolute top-0 left-0 h-14" />
        {art && (
          <Engraving
            {...FOOTER_ART}
            className="pointer-events-none absolute bottom-0 left-0 hidden h-[88%] w-auto max-w-none [mask-image:linear-gradient(to_right,black_50%,transparent_95%)] lg:block"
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
