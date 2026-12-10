import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react"
import type { ReactNode } from "react"
import { ArrowUpRight, RotateCcw } from "lucide-react"
import { HubContext } from "../lib/hub-context"
import type { HubContextValue } from "../lib/hub-context"
import { BotContext, BotProviderContext, useCanvasState } from "../lib/bot-context"
import type { BotChat, BotContextValue } from "../lib/bot-context"
import { Shell } from "../components/Shell"
import { linkProps } from "../lib/router"
import { DemoStore } from "./store"

const REPO_URL = "https://github.com/sumitttt4/Kestrel"
const SELF_HOST_URL = `${REPO_URL}#run-it`

const StoreContext = createContext<DemoStore | null>(null)

function useStore() {
  const store = useContext(StoreContext)
  if (!store) throw new Error("useStore outside DemoShell")
  return store
}

/**
 * `/demo`: the real workbench screens on an in-memory store. No request goes
 * to `/agents/*` or `/api/*`, and no WebSocket opens. Reloading starts over.
 */
export default function DemoShell() {
  const [store, setStore] = useState(() => new DemoStore())
  // A reset remounts the screens too, so no card keeps a stale "Approved".
  const [generation, setGeneration] = useState(0)
  // Pending scripted beats stop when the demo unmounts or resets.
  useEffect(() => () => store.dispose(), [store])

  const hub = useSyncExternalStore(store.subscribe, store.getHub)
  const value = useMemo<HubContextValue>(
    () => ({ viewer: { userId: "demo", bypass: true }, state: hub, live: true, agent: { stub: store.hubStub }, bridgeLog: {} }),
    [hub, store]
  )

  return (
    <StoreContext.Provider value={store}>
      <HubContext.Provider value={value}>
        <BotProviderContext.Provider value={DemoBotProvider}>
          <Shell
            key={generation}
            badge={
              <DemoBadge
                onReset={() => {
                  setStore(new DemoStore())
                  setGeneration((g) => g + 1)
                }}
              />
            }
          />
        </BotProviderContext.Provider>
      </HubContext.Provider>
    </StoreContext.Provider>
  )
}

function DemoBotProvider({ botId, children }: { botId: string; children: ReactNode }) {
  const store = useStore()
  const bot = useSyncExternalStore(store.subscribe, () => store.getBot(botId))
  const canvas = useCanvasState()
  const messages = bot?.messages
  const status = bot?.status ?? "ready"

  const chat = useMemo(
    () =>
      ({
        messages: messages ?? [],
        error: undefined,
        status,
        sendMessage: async (message?: { text?: string; metadata?: { origin?: string } }) => {
          const origin = message?.metadata?.origin === "routine" ? "routine" : "chat"
          store.sendMessage(botId, message?.text ?? "", origin)
        },
        addToolApprovalResponse: async ({ id, approved, reason }: { id: string; approved: boolean; reason?: string }) =>
          store.respond(botId, id, approved, reason),
        stop: async () => store.stop(botId),
      }) as unknown as BotChat,
    [messages, status, botId, store]
  )

  const value = useMemo<BotContextValue>(
    () => ({
      botId,
      state: bot?.state,
      agent: { stub: store.botStub(botId) },
      chat,
      busy: status === "submitted" || status === "streaming",
      ...canvas,
    }),
    [botId, bot?.state, store, chat, status, canvas]
  )
  return <BotContext.Provider value={value}>{children}</BotContext.Provider>
}

/** A quiet marker that this is simulated, with the way to the real thing. */
function DemoBadge({ onReset }: { onReset: () => void }) {
  return (
    <div className="flex min-w-0 items-center gap-1" data-testid="demo-badge">
      <span className="inline-flex h-7 min-w-0 items-center gap-2 rounded-full border border-line bg-raised px-2.5 text-[12px] font-medium whitespace-nowrap text-ink-2">
        <span className="size-1.5 shrink-0 rounded-full bg-accent" />
        <span className="truncate">
          Interactive demo<span className="hidden text-muted md:inline"> · Simulated state</span>
        </span>
      </span>
      <button
        type="button"
        onClick={onReset}
        title="Start the demo over"
        aria-label="Reset demo"
        className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted transition-colors duration-150 hover:bg-hover hover:text-ink"
      >
        <RotateCcw size={13} />
      </button>
      <a
        {...linkProps("/docs")}
        className="hidden h-7 shrink-0 items-center rounded-md px-2 text-[12px] font-medium whitespace-nowrap text-ink-2 transition-colors duration-150 hover:bg-hover hover:text-ink md:inline-flex"
      >
        Docs
      </a>
      <a
        href={SELF_HOST_URL}
        target="_blank"
        rel="noreferrer"
        className="hidden h-7 shrink-0 items-center gap-1 rounded-md px-2 text-[12px] font-medium whitespace-nowrap text-ink-2 transition-colors duration-150 hover:bg-hover hover:text-ink lg:inline-flex"
      >
        Self-host <ArrowUpRight size={12} />
      </a>
    </div>
  )
}
