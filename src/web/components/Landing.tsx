import { useState } from "react"
import { ArrowRight, Check, Eye, GitBranch as Github, Globe, Hand, KeyRound, LayoutGrid, Lock, MousePointer2, Plus, Terminal } from "lucide-react"
import { linkProps } from "../lib/router"
import { cx } from "../lib/ui"
import { Wordmark } from "./Brand"
import { CodeBlock, HAS_APP, REPO_URL, SiteNav, useScrollToHash } from "./Site"
import { ShimmeringText } from "./ui/shimmering-text"
import { BotAvatar, PixelBot } from "./BotAvatar"
import { DitherEdge, Engraving, useImageAvailable } from "./Engraving"
import type { BotLook, BotStatus } from "@/shared/protocol"


// Fixed looks for the bots on this page, spread around the colour wheel.
const LOOKS: Record<string, BotLook> = {
  scout: { shape: 1, hue: 215 },
  ledger: { shape: 6, hue: 150 },
  triage: { shape: 5, hue: 28 },
  docs: { shape: 3, hue: 270 },
  builder: { shape: 11, hue: 190 },
  watcher: { shape: 9, hue: 330 },
  kestrel: { shape: 8, hue: 222 },
}

function Bot(props: Omit<React.ComponentProps<typeof BotAvatar>, "look">) {
  return <BotAvatar {...props} look={LOOKS[props.id]} />
}

/** Every body, once, walking around the colour wheel. */
function BotParade({ size = 44, className }: { size?: number; className?: string }) {
  return (
    <div className={cx("flex flex-wrap items-end justify-center gap-x-4 gap-y-2", className)}>
      {Array.from({ length: 12 }, (_, i) => (
        <PixelBot key={i} look={{ shape: i, hue: (i * 30 + 200) % 360 }} mouth={i % 3} size={size} className="motion-safe:transition-transform motion-safe:duration-200 hover:-translate-y-1" />
      ))}
    </div>
  )
}

export function Landing() {
  useScrollToHash()
  return (
    <div className="min-h-full bg-canvas text-ink">
      <SiteNav page="landing" />
      <Hero />
      <ProductWindow />
      <Statement />
      <Jobs />
      <Team />
      <BringYourAI />
      <HowItWorks />
      <RunIt />
      <Faq />
      <Footer />
    </div>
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

      <div className="relative overflow-hidden rounded-[28px] bg-brand px-3 pt-14 pb-3 sm:px-8 sm:pb-8">
        <div className="absolute top-5 right-5 sm:right-9">
          <a {...linkProps("/demo")} className="font-mono text-[11.5px] text-white/80 underline-offset-4 hover:text-white hover:underline">
            open the live demo →
          </a>
        </div>
        <div className="pointer-events-none absolute top-4 left-5 flex -space-x-1 sm:left-9">
          {DEMO_BOTS.map((b) => (
            <Bot key={b.name} id={b.name.toLowerCase()} size={28} className="rounded-lg ring-2 ring-brand" />
          ))}
        </div>
        <div className="relative overflow-hidden rounded-2xl border border-black/30 bg-panel shadow-[0_30px_80px_-30px_rgba(0,0,0,0.7)]">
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
                  <Bot id={b.name.toLowerCase()} size={26} status={b.status} />
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium">{b.name}</div>
                    <div className="truncate text-[11.5px] text-muted">{b.job}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-3 border-r border-divider p-4 text-[13px]">
              <div className="ml-auto w-fit max-w-[85%] rounded-xl bg-hover px-3 py-2">Check the three pricing pages and tell me what moved this week.</div>
              <div className="rounded-xl border border-line bg-panel">
                <div className="flex items-center gap-2 border-b border-divider px-3 py-2 text-[11.5px] text-muted">
                  <Terminal size={12} /> 3 steps <span className="ml-auto font-mono">2.4s</span>
                </div>
                <div className="space-y-2 px-3 py-2.5">
                  <DemoStep title="Read page" detail="acme.dev/pricing" note="1.2s" />
                  <DemoStep title="Read page" detail="northwind.io/plans" note="0.9s" />
                  <DemoStep title="Write file" detail="reports/pricing-dec-10.md" note="new" />
                </div>
              </div>
              <div className="flex gap-2.5">
                <Bot id="scout" size={22} />
                <div className="min-w-0 text-[12.5px] leading-relaxed text-ink-2">
                  <span className="text-ink">Contoso raised Team from $25 to $29.</span> Acme and Northwind didn&apos;t change.
                  <div className="mt-2 flex w-fit items-center gap-1.5 rounded-md border border-line bg-raised px-2 py-1 font-mono text-[11px] text-ink-2">
                    <LayoutGrid size={11} className="text-accent-text" /> pricing-dec-10.md
                  </div>
                </div>
              </div>

              <div className="mt-auto space-y-2 pt-2">
                <div className="flex items-center gap-3 rounded-xl border border-warn-line bg-warn-soft px-3 py-2.5">
                  <span className="size-1.5 shrink-0 rounded-full bg-dot-attention" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-semibold text-ink">Run code?</div>
                    <div className="truncate font-mono text-[11px] text-ink-2">python diff_prices.py</div>
                  </div>
                  <span className="rounded-md border border-line bg-panel px-2.5 py-1 text-[12px] font-medium">Deny</span>
                  <span className="rounded-md bg-accent px-2.5 py-1 text-[12px] font-medium text-on-accent">Approve</span>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-line bg-raised px-3 py-2 text-[12.5px] text-muted">
                  Message Scout…
                  <span className="ml-auto grid size-6 place-items-center rounded-md bg-accent text-on-accent">
                    <ArrowRight size={12} />
                  </span>
                </div>
              </div>
            </div>

            <div className="hidden flex-col md:flex">
              <div className="flex h-11 items-center gap-2 border-b border-divider px-3">
                <span className="flex items-center gap-1.5 text-[11.5px] font-medium text-ink-2">
                  <span className="size-1.5 rounded-full bg-dot-working" /> Live View
                </span>
                <span className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md bg-raised px-2 py-1 font-mono text-[11px] text-muted">
                  <Lock size={10} className="shrink-0" /> <span className="truncate">contoso.com/pricing</span>
                </span>
                <span className="flex items-center gap-1 rounded-md border border-line px-2 py-1 text-[11px] text-ink-2">
                  <Hand size={11} /> Take over
                </span>
              </div>

              <div className="relative flex-1 overflow-hidden bg-canvas px-6 pt-5">
                <div className="flex items-center justify-between text-[10.5px] text-muted">
                  <span className="flex items-center gap-1.5 text-[12px] font-semibold text-ink">
                    <span className="size-3 rounded-[4px] bg-tint-steel/70" /> contoso
                  </span>
                  <span className="flex gap-3">
                    <span>Product</span>
                    <span className="text-ink">Pricing</span>
                    <span>Docs</span>
                  </span>
                </div>
                <div className="mt-7 font-display text-[22px] leading-tight font-semibold tracking-[-0.03em]">Pricing that grows with you</div>
                <div className="mt-2 flex w-fit rounded-full border border-line p-0.5 text-[10px]">
                  <span className="rounded-full bg-raised px-2 py-0.5 text-ink">Monthly</span>
                  <span className="px-2 py-0.5 text-muted">Yearly</span>
                </div>
                <div className="mt-6 grid grid-cols-3 gap-3">
                  {PLANS.map((p) => (
                    <div key={p.name} className="relative">
                      {p.changed && (
                        <>
                          <span aria-hidden className="pointer-events-none absolute -inset-1.5 rounded-xl border-[1.5px] border-accent" />
                          {[
                            "-top-[9px] -left-[9px]",
                            "-top-[9px] -right-[9px]",
                            "-bottom-[9px] -left-[9px]",
                            "-bottom-[9px] -right-[9px]",
                          ].map((pos) => (
                            <span key={pos} aria-hidden className={cx("absolute size-[7px] rounded-[2px] border border-accent bg-canvas", pos)} />
                          ))}
                          <span className="absolute -top-7 -left-1.5 rounded-md bg-accent px-1.5 py-0.5 font-mono text-[10px] whitespace-nowrap text-on-accent">$25 → $29</span>
                        </>
                      )}
                      <div className="rounded-lg border border-line bg-panel p-3">
                        <div className="text-[11px] text-ink-2">{p.name}</div>
                        <div className="mt-1.5 text-[19px] font-semibold tracking-[-0.02em]">${p.price}</div>
                        <div className="text-[10px] text-muted">per seat / month</div>
                        <div className={cx("mt-3 rounded-md py-1 text-center text-[10.5px] font-medium", p.changed ? "bg-ink text-canvas" : "border border-line text-ink-2")}>Choose</div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="pointer-events-none absolute top-[258px] left-[49%] flex items-start">
                  <MousePointer2 size={18} className="fill-accent text-accent" />
                  <span className="mt-3.5 -ml-1 flex items-center gap-1 rounded-md bg-accent py-0.5 pr-1.5 pl-1 text-[10.5px] font-medium text-on-accent">
                    <Bot id="scout" size={14} tile={false} /> Scout
                  </span>
                </div>
                <div className="mt-8 space-y-2.5 opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent)]">
                  <div className="h-2 w-1/3 rounded bg-line" />
                  <div className="h-2 w-2/3 rounded bg-line" />
                  <div className="h-2 w-1/2 rounded bg-line" />
                </div>
              </div>

              <div className="flex items-center gap-3 border-t border-divider px-3 py-2 text-[11px] text-muted">
                <ShimmeringText text="Reading the Team plan" />
                <span className="h-1 flex-1 overflow-hidden rounded-full bg-line">
                  <span className="block h-full w-2/3 rounded-full bg-accent" />
                </span>
                <span className="font-mono">4 / 6</span>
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
  { name: "Starter", price: 9 },
  { name: "Team", price: 29, changed: true },
  { name: "Scale", price: 99 },
]

function DemoStep({ title, detail, note }: { title: string; detail: string; note: string }) {
  return (
    <div className="flex items-center gap-2 text-[12.5px]">
      <Check size={13} className="text-dot-working" />
      <span className="shrink-0 font-medium whitespace-nowrap">{title}</span>
      <span className="truncate font-mono text-[11.5px] text-ink-2">{detail}</span>
      <span className="ml-auto shrink-0 text-[11.5px] text-muted">{note}</span>
    </div>
  )
}

// ── Sections ─────────────────────────────────────────────────────────────

/** One big sentence with the bots and the product dropped inline. */
function Statement() {
  const chip = "mx-1 inline-flex translate-y-[-0.08em] items-center gap-1.5 rounded-xl border border-line bg-raised px-2.5 py-1 align-middle font-sans text-[0.42em] font-medium tracking-normal text-ink-2"
  return (
    <section className="mx-auto max-w-[1120px] px-6 pt-8 pb-28">
      <p className="max-w-[24ch] font-display text-[34px] leading-[1.12] font-semibold tracking-[-0.045em] sm:text-[50px]">
        hand a bot the job
        <span className="mr-0.5 ml-2 inline-flex translate-y-[-0.06em] -space-x-1 align-middle">
          {["scout", "ledger", "triage"].map((id) => (
            <Bot key={id} id={id} size={36} className="rounded-lg ring-2 ring-canvas" />
          ))}
        </span>
        . it works in its own browser
        <span className={chip}>
          <Globe size={14} className="text-accent-text" /> live view
        </span>
        and stops to ask
        <span className={chip}>
          <Hand size={14} className="text-accent-text" /> approve
        </span>
        before anything risky.
      </p>
    </section>
  )
}

const ROLES = [
  { id: "scout", name: "researcher", body: "Opens the tabs you never get to, keeps the sources, and hands back a short brief." },
  { id: "watcher", name: "watcher", body: "Checks a page on a schedule and stays quiet until something actually changes." },
  { id: "triage", name: "inbox runner", body: "Takes webhooks from your tools, ignores the noise and acts on what matters." },
  { id: "builder", name: "builder", body: "Writes and runs code in a sandbox. Every file it makes lands in its workspace." },
  { id: "ledger", name: "account keeper", body: "Logs in through you, pulls the numbers and files the report where you want it." },
  { id: "docs", name: "docs writer", body: "Reads the changes from the week and drafts the notes. Publishes nothing on its own." },
]

/** Roles, on a raised card set into a blue panel. */
function Jobs() {
  return (
    <section className="mx-auto max-w-[1120px] px-6 pb-28">
      <div className="relative overflow-hidden rounded-[28px] bg-brand px-3 pt-16 pb-24 sm:px-12">
        <DitherEdge to="top" cell={7} className="absolute inset-x-0 top-0 h-12 opacity-60" />
        <DitherEdge to="bottom" cell={7} className="absolute inset-x-0 bottom-0 h-16" />
        <BotParade size={40} className="relative mx-auto mb-10 max-w-[720px]" />
        <div className="relative mx-auto max-w-[880px] rounded-2xl border border-black/30 bg-panel p-6 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.7)] sm:p-10">
          <h2 className="font-display text-[36px] leading-[1.02] font-semibold tracking-[-0.045em] sm:text-[48px]">give each bot a job.</h2>
          <p className="mt-3 text-[15px] text-ink-2">One bot, one job, one chat. Start with one and hire more as the work grows.</p>
          <div className="mt-9 grid gap-x-10 gap-y-7 sm:grid-cols-2">
            {ROLES.map((r) => (
              <div key={r.id} className="flex gap-3.5">
                <Bot id={r.id} size={32} />
                <div>
                  <div className="text-[15px] font-semibold tracking-[-0.01em]">{r.name}</div>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-ink-2">{r.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

/** What every bot gets: four tiles, each with a small working piece of the product. */
function Team() {
  return (
    <section className="mx-auto max-w-[1120px] px-6 pb-28">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <h2 className="max-w-[14ch] font-display text-[36px] leading-[1.02] font-semibold tracking-[-0.045em] sm:text-[48px]">a whole team, one screen.</h2>
        <p className="max-w-[40ch] text-[15px] leading-relaxed text-ink-2">
          Every bot has its own chat, browser, files and rules. They run side by side, and you see all of it.
        </p>
      </div>
      <div className="mt-10 grid gap-3 md:grid-cols-2">
        <Tile title="its own browser" body="A real Chromium session it keeps between runs. Watch it live, and take the mouse when a site wants a password.">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[12px] whitespace-nowrap">
              <Bot id="ledger" size={18} /> ledger&apos;s browser
              <span className="flex items-center gap-1 rounded-full bg-accent/15 px-1.5 py-px text-[10px] font-medium whitespace-nowrap text-accent-text">
                <span className="size-1.5 rounded-full bg-dot-attention" /> needs you
              </span>
            </div>
            <span className="rounded-md bg-accent px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-on-accent">take over</span>
          </div>
          <div className="mt-2.5 font-mono text-[11px] text-muted">billing.northwind.io/login</div>
          <div className="mt-3 space-y-2 rounded-lg border border-line bg-panel p-3">
            <div className="h-6 rounded-md border border-line bg-raised px-2 text-[11px] leading-6 text-muted">you@company.com</div>
            <div className="h-6 rounded-md border border-line-focus bg-raised px-2 text-[11px] leading-6 text-ink-2">••••••••|</div>
            <div className="text-[10.5px] text-muted">You type this. The model never sees it.</div>
          </div>
        </Tile>

        <Tile title="routines that run while you sleep" body="Ask once and it becomes a schedule, or a webhook that wakes the bot only when it matters.">
          <div className="ml-auto w-fit rounded-xl bg-accent px-3 py-1.5 text-[12px] text-on-accent">check the three pricing pages every monday</div>
          <div className="mt-3 space-y-1.5">
            {[
              ["scout", "pricing check", "mondays at 9:00", true],
              ["triage", "triage new issues", "when a webhook arrives", true],
              ["docs", "weekly notes", "fridays at 16:00", false],
            ].map(([id, name, when, on]) => (
              <div key={name as string} className="flex items-center gap-2.5 rounded-lg border border-line bg-panel px-3 py-2">
                <Bot id={id as string} size={18} />
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] font-medium">{name}</div>
                  <div className="font-mono text-[10.5px] text-muted">{when}</div>
                </div>
                <span className={cx("flex h-4 w-7 items-center rounded-full p-0.5", on ? "justify-end bg-accent" : "bg-line")}>
                  <span className="size-3 rounded-full bg-white" />
                </span>
              </div>
            ))}
          </div>
        </Tile>

        <Tile title="ask first, or never" body="Allow, ask first or block, for each kind of action. A loop guard and a step limit catch the rest.">
          <div className="space-y-1.5">
            {RULES.slice(2).map((r) => (
              <div key={r.action} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-panel px-3 py-2">
                <span className="text-[12px]">{r.action}</span>
                <span
                  className={cx(
                    "rounded-md px-2 py-0.5 text-[10.5px] font-medium",
                    r.rule === "ask" && "bg-accent text-on-accent",
                    r.rule === "block" && "bg-danger-soft text-danger",
                    r.rule === "allow" && "bg-hover text-ink",
                  )}
                >
                  {r.rule === "ask" ? "ask first" : r.rule}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-warn-line bg-warn-soft px-3 py-2 text-[12px]">
            <Bot id="scout" size={18} /> <span className="whitespace-nowrap">scout wants to run</span> <span className="hidden font-mono text-[11px] text-ink-2 sm:inline">diff_prices.py</span>
            <span className="ml-auto rounded-md bg-accent px-2 py-0.5 text-[11px] font-medium text-on-accent">approve</span>
          </div>
        </Tile>

        <Tile title="one board for every bot" body="The Mission Board shows what is queued, what is running and what is waiting on you.">
          <div className="grid grid-cols-3 gap-2">
            {[
              ["queued", [["docs", "weekly notes"]]],
              ["working", [["scout", "pricing diff"], ["builder", "fix login test"]]],
              ["needs you", [["ledger", "sign in"]]],
            ].map(([col, cards]) => (
              <div key={col as string} className="rounded-lg border border-line bg-panel p-2">
                <div className={cx("mb-2 text-[10px] font-semibold tracking-[0.05em] uppercase", col === "needs you" ? "text-accent-text" : "text-muted")}>{col as string}</div>
                <div className="space-y-1.5">
                  {(cards as string[][]).map(([id, t]) => (
                    <div key={t} className={cx("flex items-center gap-1.5 rounded-md border bg-raised px-1.5 py-1.5 text-[10.5px]", col === "needs you" ? "border-accent/50" : "border-line")}>
                      <Bot id={id} size={14} />
                      <span className="truncate">{t}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Tile>
      </div>
    </section>
  )
}

function Tile({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col rounded-[22px] border border-line bg-panel p-6">
      <h3 className="text-[18px] font-semibold tracking-[-0.02em]">{title}</h3>
      <p className="mt-1.5 max-w-[46ch] text-[13.5px] leading-relaxed text-ink-2">{body}</p>
      <div className="mt-5 flex-1 rounded-2xl border border-divider bg-canvas p-4">{children}</div>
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

const ENGINES = ["claude", "codex", "gemini", "workers ai", "ai gateway", "a fallback model"]

function BringYourAI() {
  return (
    <section className="overflow-hidden pb-28">
      <div className="mx-auto flex max-w-[1120px] flex-col gap-4 px-6 md:flex-row md:items-end md:justify-between">
        <h2 className="max-w-[13ch] font-display text-[36px] leading-[1.02] font-semibold tracking-[-0.045em] sm:text-[48px]">bring the ai you already pay for.</h2>
        <p className="max-w-[40ch] text-[15px] leading-relaxed text-ink-2">
          Point heavy work at the CLI on your laptop, or let it run on the models in your Cloudflare account.
        </p>
      </div>
      <div className="relative mt-12 -rotate-2 border-y border-black/30 bg-brand py-3.5">
        <div className="k-marquee flex w-max gap-10 whitespace-nowrap">
          {[...ENGINES, ...ENGINES, ...ENGINES, ...ENGINES].map((e, i) => (
            <span key={i} className="flex items-center gap-2.5 font-display text-[26px] font-semibold tracking-[-0.03em] text-white">
              <Terminal size={18} className="text-brand-ink" /> {e}
            </span>
          ))}
        </div>
      </div>
      <div className="mx-auto mt-14 grid max-w-[1120px] gap-8 px-6 sm:grid-cols-3">
        <div>
          <div className="text-[14px] font-medium">Sign in once, on your laptop</div>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-2">The bridge finds the claude, codex or gemini CLI you already use and runs it in a throwaway folder.</p>
          <code className="mt-3 inline-block rounded-md border border-line bg-code px-2 py-1 font-mono text-[11.5px] text-ink-2">
            <span className="text-accent">$ </span>pnpm bridge
          </code>
        </div>
        <div>
          <div className="text-[14px] font-medium">Nothing opens on your machine</div>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-2">It dials out to your Worker over one authenticated WebSocket and streams the answer back live.</p>
        </div>
        <div>
          <div className="text-[14px] font-medium">Laptop asleep? Still answered</div>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-2">The cloud model takes the turn instead, with a second model ready if the first one fails.</p>
        </div>
      </div>
    </section>
  )
}

function HowItWorks() {
  const steps = [
    {
      title: "deploy it",
      body: "One Worker and two Durable Objects, on your own Cloudflare account.",
      bar: "bg-tint-sky",
      widget: (
        <code className="rounded-md border border-line bg-code px-2 py-1 font-mono text-[11px] text-ink-2">
          <span className="text-accent">$ </span>pnpm run deploy
        </code>
      ),
    },
    {
      title: "hire a bot",
      body: "Give it a name and a job in plain words, then set what it may do alone.",
      bar: "bg-tint-azure",
      widget: (
        <div className="grid w-fit grid-cols-3 gap-2">
          {["scout", "ledger", "triage", "docs", "builder", "watcher"].map((id) => (
            <Bot key={id} id={id} size={24} />
          ))}
        </div>
      ),
    },
    {
      title: "give it work",
      body: "Chat with it, put it on a schedule, or point a webhook at it.",
      bar: "bg-tint-teal",
      widget: <div className="rounded-lg border border-line bg-raised px-2.5 py-1.5 text-[11.5px] text-ink-2">compare the three pricing pages</div>,
    },
    {
      title: "watch and steer",
      body: "Follow each step, approve the risky ones, take the browser when needed.",
      bar: "bg-tint-sage",
      widget: (
        <div className="flex gap-1.5">
          <span className="rounded-md bg-accent px-2 py-0.5 text-[11px] font-medium text-on-accent">approve</span>
          <span className="rounded-md border border-line px-2 py-0.5 text-[11px] font-medium">take over</span>
        </div>
      ),
    },
  ]
  return (
    <section id="how" className="mx-auto scroll-mt-20 max-w-[1120px] px-6 pb-28">
      <h2 className="max-w-[18ch] font-display text-[36px] leading-[1.02] font-semibold tracking-[-0.045em] sm:text-[48px]">from deploy to a working bot in a few minutes.</h2>
      <ol className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((s, i) => (
          <li key={s.title} className="relative flex min-h-[260px] flex-col overflow-hidden rounded-[22px] border border-line bg-panel p-5">
            <div className="font-display text-[40px] leading-none font-semibold tracking-[-0.04em]">{i + 1}</div>
            <div className="mt-4 text-[15px] font-semibold tracking-[-0.01em]">{s.title}</div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-2">{s.body}</p>
            <div className="mt-auto pt-5">{s.widget}</div>
            <span className={cx("absolute inset-x-0 bottom-0 h-1 opacity-70", s.bar)} />
          </li>
        ))}
      </ol>
    </section>
  )
}

/** The two real ways to run Kestrel, side by side, with the commands to start. */
function RunIt() {
  return (
    <section id="run" className="mx-auto max-w-[1120px] scroll-mt-20 px-6 pb-28">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <div className="font-mono text-[12px] text-accent-text">run it yourself</div>
          <h2 className="mt-2 max-w-[20ch] font-display text-[36px] leading-[1.02] font-semibold tracking-[-0.045em] sm:text-[48px]">free on your laptop, or always on in the cloud.</h2>
        </div>
        <a {...linkProps("/docs")} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-panel px-4 text-[13.5px] font-medium text-ink transition-colors hover:border-line-focus hover:bg-raised">
          Read the full docs <ArrowRight size={15} />
        </a>
      </div>

      <div className="mt-10 grid gap-3 lg:grid-cols-2">
        <PlanCard
          name="Local & free"
          price="$0"
          blurb="The full /app workbench on your own Windows, macOS or Linux machine. Bots run while your laptop and pnpm dev are running."
          points={[
            "Clone, install and run in about five minutes",
            "pnpm bridge sends heavy work to the claude, codex or gemini CLI you're already signed in to, at no extra API cost",
            "Models and the browser run on your free Cloudflare account, within its free daily allowances",
            "Host just the landing page and /demo on Cloudflare Pages with pnpm run build:static, also $0",
          ]}
          code={"git clone https://github.com/sumitttt4/Kestrel.git\ncd Kestrel && pnpm install\ncp .dev.vars.example .dev.vars\npnpm dev   # http://localhost:3000/app"}
          more={{ label: "Local quickstart", href: "/docs#local" }}
        />
        <PlanCard
          featured
          name="24/7 cloud"
          price="$5"
          blurb="Always-on bots on Cloudflare Workers Paid: they keep working, checking and answering webhooks while your laptop sleeps."
          points={[
            "Durable Objects keep each bot's chat, files and rules",
            "Browser Run with Live View takeover, scheduled checks and webhooks",
            "Code runs in Dynamic Workers sandboxes",
            "Free Cloudflare Access locks /app, /agents/* and /api/* to your email; / and /demo stay public",
          ]}
          code={"npx cf auth login\nnpx cf deploy --secrets-file .dev.vars.production"}
          costs={[
            ["Workers Paid plan", "$5/mo"],
            ["Cloudflare Access (up to 50 users)", "$0"],
            ["Local CLI bridge, laptop awake", "$0 extra"],
            ["Background model, laptop asleep", "pennies/mo"],
          ]}
          more={{ label: "Deploy guide", href: "/docs#deploy" }}
        />
      </div>
      <p className="mt-4 text-[12.5px] text-muted">
        Prices are Cloudflare's. The $5 plan includes a monthly allowance; heavy use of models or the browser beyond it is billed by use.{" "}
        <a href="https://developers.cloudflare.com/workers/platform/pricing/" target="_blank" rel="noreferrer" className="text-ink-2 underline underline-offset-2 hover:text-ink">
          Workers pricing
        </a>
      </p>
    </section>
  )
}

function PlanCard({
  name,
  price,
  blurb,
  points,
  code,
  costs,
  more,
  featured = false,
}: {
  name: string
  price: string
  blurb: string
  points: string[]
  code: string
  costs?: [string, string][]
  more: { label: string; href: string }
  featured?: boolean
}) {
  return (
    <div className={cx("flex min-w-0 flex-col rounded-[22px] border p-5 sm:p-7", featured ? "border-accent/50 bg-raised" : "border-line bg-panel")}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-[15px] font-semibold tracking-[-0.01em]">{name}</div>
          <p className="mt-1.5 max-w-[44ch] text-[13.5px] leading-relaxed text-ink-2">{blurb}</p>
        </div>
        <div className="shrink-0 text-right">
          <span className="font-display text-[40px] leading-none font-semibold tracking-[-0.04em]">{price}</span>
          <span className="text-[13px] text-muted">/mo</span>
        </div>
      </div>
      <ul className="mt-5 space-y-2.5 text-[13.5px] text-ink-2">
        {points.map((p) => (
          <li key={p} className="flex gap-2.5">
            <Check size={15} className={cx("mt-0.5 shrink-0", featured ? "text-accent-text" : "text-dot-working")} />
            <span>{p}</span>
          </li>
        ))}
      </ul>
      {costs && (
        <dl className="mt-5 divide-y divide-divider rounded-xl border border-line bg-panel text-[13px]">
          {costs.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-4 px-4 py-2">
              <dt className="text-ink-2">{k}</dt>
              <dd className="font-mono text-[12.5px] text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <CodeBlock code={code} className="mt-5" />
      <a {...linkProps(more.href)} className="mt-5 inline-flex items-center gap-1.5 self-start text-[13.5px] font-medium text-accent-text hover:underline hover:underline-offset-4">
        {more.label} <ArrowRight size={14} />
      </a>
    </div>
  )
}

const FAQ = [
  {
    q: "What exactly is Kestrel?",
    a: "A workbench for AI bots that do real jobs: research, reports, support triage. Each bot gets its own browser, its own files in /workspace and its own rules. You watch every step in a live stream, step in when it needs you, and track all of them on one Mission Board.",
  },
  {
    q: "Is it really open source? What does it cost?",
    a: "Yes, MIT licensed. You deploy it to your own Cloudflare account, so your bots, chats and files stay there. Kestrel itself is free; you pay Cloudflare only for what your bots use (Workers, Durable Objects, Workers AI and Browser Run), and the live demo costs nothing to host.",
  },
  {
    q: "Which AI models does it use?",
    a: "Any model on Workers AI or behind AI Gateway. You pick a main model for chat, a cheaper background model for routines and webhooks, and a fallback that takes over if the main one fails. With the local bridge, heavy work can go to the Claude Code, Codex or Gemini CLI you already pay for.",
  },
  {
    q: "Can a bot see my passwords?",
    a: "No. When a site asks you to sign in, the bot pauses and hands you the browser through Live View. You type the password yourself and press I'm done; the bot carries on from the signed-in page, and the password never reaches the model.",
  },
  {
    q: "What stops a bot from doing something I didn't want?",
    a: "You set a rule for each kind of action: allow, ask first or block. Ask first pauses the bot on an Approval Card until you say yes. Every turn also has a step limit, a loop guard stops repeated tool calls, and scheduled runs can never do anything that is set to ask first.",
  },
  {
    q: "Do skills run code on my account?",
    a: "No. A skill is a set of read-only instructions pinned to an exact commit, so it can't change under you. You can add one from a GitHub URL, an npx skills add line or a site's agent-skills index, and Kestrel never runs the scripts that come with it.",
  },
  {
    q: "Do I need the local bridge?",
    a: "No, it's optional. Without it, every turn runs on the cloud model. With it, a small Node process on your machine (Windows, macOS or Linux) connects out to your Worker and runs the CLI you choose in a throwaway folder, streaming its output back into the chat.",
  },
]

function Faq() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <section id="faq" className="mx-auto scroll-mt-20 grid max-w-[1120px] gap-12 px-6 pb-32 lg:grid-cols-[1fr_1.5fr]">
      <div>
        <h2 className="font-display text-[36px] leading-[1.02] font-semibold tracking-[-0.045em] sm:text-[48px]">questions.</h2>
        <p className="mt-3 text-[14.5px] text-ink-2">
          Something missing?{" "}
          <a href={`${REPO_URL}/issues`} target="_blank" rel="noreferrer" className="text-accent-text underline-offset-4 hover:underline">
            Open an issue
          </a>
          .
        </p>
        <Bot id="kestrel" size={112} tile={false} className="mt-10 hidden lg:flex" />
      </div>
      <div className="space-y-2">
        {FAQ.map((item, i) => {
          const isOpen = open === i
          return (
            <div
              key={item.q}
              className={cx(
                "rounded-2xl border bg-panel transition-colors duration-300",
                isOpen ? "border-line-focus bg-raised" : "border-line hover:border-line-focus",
              )}
            >
              <h3>
                <button
                  id={`faq-q-${i}`}
                  aria-controls={`faq-a-${i}`}
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="flex w-full items-center justify-between gap-4 rounded-2xl px-5 py-4 text-left text-[15px] font-medium"
                >
                  {item.q}
                  <span
                    className={cx(
                      "flex size-7 shrink-0 items-center justify-center rounded-full border transition-all duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none",
                      isOpen ? "rotate-45 border-accent bg-accent text-on-accent" : "border-line text-muted",
                    )}
                  >
                    <Plus size={15} />
                  </span>
                </button>
              </h3>
              {/* Rows 0fr→1fr animates to the answer's natural height. */}
              <div
                id={`faq-a-${i}`}
                role="region"
                aria-labelledby={`faq-q-${i}`}
                className={cx(
                  "grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none",
                  isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
                )}
              >
                <div className="overflow-hidden" inert={!isOpen}>
                  <p
                    className={cx(
                      "px-5 pb-5 text-[14px] leading-relaxed text-ink-2 transition-[opacity,transform] duration-300 motion-reduce:transition-none",
                      isOpen ? "translate-y-0 opacity-100 delay-75" : "-translate-y-1 opacity-0",
                    )}
                  >
                    {item.a}
                  </p>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

/**
 * The closing call to action and the footer: one blue band with the whole
 * aqueduct as its backdrop. The picture's empty sky on the right holds the
 * text, so there is no dark strip under it.
 */
function Footer() {
  const art = useImageAvailable(FOOTER_ART.src) === true
  return (
    <footer className="relative isolate overflow-hidden bg-brand text-white">
      <DitherEdge to="top" className="absolute top-0 left-0 z-10 h-14" />
      {art && (
        <Engraving
          {...FOOTER_ART}
          className="pointer-events-none absolute inset-0 hidden size-full object-cover object-left-bottom lg:block"
        />
      )}
      <div
        className={cx(
          "relative px-6 pt-32 pb-10",
          art ? "lg:flex lg:min-h-[56.25vw] lg:flex-col lg:justify-between lg:pr-[6vw] lg:pl-[59vw]" : "mx-auto max-w-[1120px]",
        )}
      >
        <div className={cx("text-center", art && "lg:text-left")}>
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
            <a {...linkProps("/docs")} className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/30 px-5 text-[15px] font-medium text-white transition-colors duration-150 hover:bg-white/10">
              <KeyRound size={16} /> Self-host guide
            </a>
          </div>
        </div>

        <div className="mt-20 text-[13px]">
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-[1.4fr_1fr_1fr]">
            <div className="col-span-2 sm:col-span-1">
              <Wordmark className="text-white" />
              <p className="mt-3 max-w-[30ch] text-white/75">A team of AI bots you can watch work, on your own Cloudflare account.</p>
            </div>
            <FooterCol title="product" links={[["Live demo", "/demo", true], ["Docs", "/docs", true], ["Free vs. cloud", "#run"], ["Questions", "#faq"], ...(HAS_APP ? [["Sign in", "/app", true] as [string, string, boolean]] : [])]} />
            <FooterCol title="project" links={[["GitHub", REPO_URL], ["Self-host guide", "/docs#deploy", true], ["Report an issue", `${REPO_URL}/issues`]]} />
          </div>
          <div className="mt-10 flex flex-col gap-1.5 border-t border-white/20 pt-5 font-mono text-[11px] text-white/65">
            <span>MIT licensed. Bots, chats and numbers in the previews are sample data.</span>
            <span>
              Architecture inspired by{" "}
              <a className="underline underline-offset-2 hover:text-white" href="https://github.com/fayazara/coworkers" target="_blank" rel="noreferrer">
                fayazara/coworkers
              </a>
            </span>
            <span>
              UI components from{" "}
              <a className="underline underline-offset-2 hover:text-white" href="https://rareui.com" target="_blank" rel="noreferrer">
                Rare UI
              </a>{" "}
              and{" "}
              <a className="underline underline-offset-2 hover:text-white" href="https://github.com/elevenlabs/ui" target="_blank" rel="noreferrer">
                ElevenLabs UI
              </a>
            </span>
          </div>
        </div>
      </div>
      {/* Phones: the aqueduct fills the width (it covers the left 57% of the picture; the rest is sky). */}
      {art && <Engraving {...FOOTER_ART} className="pointer-events-none relative -z-10 -mt-16 block w-[174%] max-w-none lg:hidden" />}
    </footer>
  )
}

function FooterCol({ title, links }: { title: string; links: [string, string, boolean?][] }) {
  return (
    <div>
      <div className="font-mono text-[11px] text-white/60">{title}</div>
      <ul className="mt-3 space-y-2">
        {links.map(([label, href, internal]) => (
          <li key={label}>
            {internal ? (
              <a {...linkProps(href)} className="text-white/85 transition-colors hover:text-white">
                {label}
              </a>
            ) : (
              <a href={href} {...(href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})} className="text-white/85 transition-colors hover:text-white">
                {label}
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
