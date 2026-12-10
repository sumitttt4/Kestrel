import { Suspense, lazy, useEffect, useRef, useState } from "react"
import { BookOpen, Puzzle } from "lucide-react"
import { HubProvider, useHub, useViewer } from "./lib/hub"
import { linkProps, matchRoute, navigate, usePath } from "./lib/router"
import { relativeTime } from "./lib/format"
import { Empty, Mono, Segmented, cx } from "./lib/ui"
import { KestrelMark } from "./components/Brand"
import { Workbench } from "./components/Workbench"

// Loaded on demand: most sessions live in the Workbench.
const MissionBoard = lazy(() => import("./components/MissionBoard").then((m) => ({ default: m.MissionBoard })))
const SkillDrawer = lazy(() => import("./components/SkillDrawer").then((m) => ({ default: m.SkillDrawer })))

export default function AppShell() {
  const { viewer, error } = useViewer()
  if (error) return <Empty title="Can't open Kestrel">{error}</Empty>
  if (!viewer) return <Empty title="Loading" />
  return (
    <HubProvider viewer={viewer}>
      <Signed />
    </HubProvider>
  )
}

function Signed() {
  const route = matchRoute(usePath())
  const { state } = useHub()
  const [skillsOpen, setSkillsOpen] = useState(false)
  // Mount the drawer on first open, then keep it for the close animation.
  const [skillsLoaded, setSkillsLoaded] = useState(false)
  const botId = route.name === "workbench" ? route.botId : undefined
  const waiting = state.bots.filter((b) => b.status === "needs_approval" || b.status === "needs_login").length

  // The tab title tells you when a bot is waiting.
  useEffect(() => {
    document.title = waiting > 0 ? `(${waiting}) Kestrel` : "Kestrel"
  }, [waiting])

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-12 shrink-0 items-center gap-4 border-b border-line bg-panel px-4">
        <a {...linkProps("/")} className="flex items-center gap-2 text-[14px] font-semibold tracking-[-0.02em]">
          <KestrelMark size={18} /> kestrel
        </a>
        <Segmented
          size="sm"
          value={route.name === "board" ? "board" : "workbench"}
          options={[
            { value: "workbench", label: "Workbench" },
            {
              value: "board",
              label: (
                <span className="inline-flex items-center gap-1.5">
                  Mission Board
                  {waiting > 0 && <span className="rounded-full bg-dot-attention px-1.5 text-[10.5px] leading-[16px] font-semibold text-panel">{waiting}</span>}
                </span>
              ),
            },
          ]}
          onChange={(v) => navigate(v === "board" ? "/app/board" : "/app")}
        />
        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={() => {
              setSkillsLoaded(true)
              setSkillsOpen(true)
            }}
            className="inline-flex h-7 items-center gap-1.5 rounded-full border border-line bg-panel px-2.5 text-[12px] font-medium text-ink-2 hover:text-ink"
          >
            <Puzzle size={12} /> Skills{state.skills.length > 0 && <span className="text-muted">{state.skills.length}</span>}
          </button>
          <BridgePill />
        </div>
      </header>
      <main className="min-h-0 flex-1">
        {route.name === "board" ? (
          <Suspense fallback={<Empty title="Loading" />}>
            <MissionBoard />
          </Suspense>
        ) : (
          <Workbench botId={botId} />
        )}
      </main>
      {skillsLoaded && (
        <Suspense fallback={null}>
          <SkillDrawer open={skillsOpen} onClose={() => setSkillsOpen(false)} botId={botId} />
        </Suspense>
      )}
    </div>
  )
}

function BridgePill() {
  const { state, viewer } = useHub()
  const bridge = state.bridge
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener("mousedown", close)
    return () => window.removeEventListener("mousedown", close)
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="inline-flex h-7 items-center gap-2 rounded-full border border-line bg-panel px-2.5 text-[12px] font-medium text-ink-2 hover:text-ink"
        aria-expanded={open}
      >
        <span className={cx("size-1.5 rounded-full", bridge.online ? "bg-dot-working" : "bg-dot-idle")} />
        {bridge.online ? `Local CLI · ${bridge.clis.join(", ") || "none found"}` : "Local CLI offline"}
      </button>
      {open && (
        <div className="absolute top-9 right-0 z-30 w-[340px] rounded-xl border border-line bg-panel p-4 shadow-[0_16px_40px_-24px_rgba(0,0,0,0.3)]">
          <div className="text-[13.5px] font-semibold">Local CLI bridge</div>
          {bridge.online ? (
            <div className="mt-2 space-y-1 text-[12.5px] text-ink-2">
              <div>
                Connected from <Mono className="text-[11.5px]">{bridge.host ?? "unknown host"}</Mono>
                {bridge.platform && <> ({bridge.platform})</>}
              </div>
              <div>CLIs found: {bridge.clis.length ? bridge.clis.join(", ") : "none"}</div>
              {bridge.lastSeenAt && <div className="text-muted">Last heartbeat {relativeTime(bridge.lastSeenAt)}</div>}
            </div>
          ) : (
            <div className="mt-2 text-[12.5px] text-ink-2">
              Route heavy work to the claude, codex or gemini CLI on your machine. Without it, every turn uses the cloud model.
              <div className="mt-3 rounded-lg bg-code px-3 py-2.5 font-mono text-[11.5px] leading-[1.7] text-ink-2">
                <div>KESTREL_URL={window.location.origin}</div>
                <div>KESTREL_USER={viewer.bypass ? "demo" : "you@example.com"}</div>
                <div>BRIDGE_SECRET=&lt;your secret&gt;</div>
                <div className="text-muted">pnpm bridge</div>
              </div>
            </div>
          )}
          <a href="https://github.com/sumitttt4/Kestrel#local-cli-bridge" target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-[12px] text-ink-2 hover:text-ink">
            <BookOpen size={12} /> Setup guide
          </a>
        </div>
      )}
    </div>
  )
}
