import { CalendarClock, MessageSquare, Terminal, Webhook, X } from "lucide-react"
import { BOARD_COLUMNS } from "@/shared/protocol"
import type { BoardColumn, BotLook, MissionCard } from "@/shared/protocol"
import { useHub } from "../lib/hub-context"
import { navigate, useBase } from "../lib/router"
import { relativeTime } from "../lib/format"
import { Button, IconButton, cx } from "../lib/ui"
import { BotAvatar } from "./BotAvatar"

const COLUMN_DOT: Record<BoardColumn, string> = {
  queued: "bg-dot-scheduled",
  working: "bg-dot-working",
  needs_attention: "bg-dot-attention",
  completed: "bg-dot-idle",
}

const SOURCE_ICON = {
  chat: MessageSquare,
  routine: CalendarClock,
  webhook: Webhook,
  bridge: Terminal,
} satisfies Record<MissionCard["source"], unknown>

/** One board across every bot: what is queued, running, stuck and done. */
export function MissionBoard() {
  const { state, agent } = useHub()
  const byColumn = new Map<BoardColumn, MissionCard[]>(BOARD_COLUMNS.map((c) => [c.id, []]))
  for (const card of state.board) byColumn.get(card.column)?.push(card)
  const waiting = byColumn.get("needs_attention")?.length ?? 0

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-end justify-between gap-4 px-6 pt-6 pb-4">
        <div>
          <h1 className="font-display text-[22px] font-semibold tracking-[-0.03em]">Mission Board</h1>
          <p className="mt-0.5 text-[13px] text-ink-2">
            {state.board.length === 0
              ? "Every task your bots take on lands here."
              : waiting > 0
                ? `${waiting} ${waiting === 1 ? "task needs" : "tasks need"} you.`
                : "Nothing is waiting on you."}
          </p>
        </div>
        <Button size="sm" variant="ghost" disabled={!byColumn.get("completed")?.length} onClick={() => void agent.stub.clearCompleted()}>
          Clear completed
        </Button>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-auto px-6 pb-6 md:grid-cols-2 xl:grid-cols-4">
        {BOARD_COLUMNS.map((col) => {
          const cards = byColumn.get(col.id) ?? []
          return (
            <section key={col.id} className="flex min-h-[200px] flex-col rounded-xl border border-line bg-panel/60">
              <header className="flex items-center gap-2 border-b border-divider px-3.5 py-2.5">
                <span className={cx("size-2 rounded-full", COLUMN_DOT[col.id])} />
                <span className="text-[13px] font-medium">{col.title}</span>
                <span className="text-[12px] text-muted">{cards.length}</span>
              </header>
              <div className="min-h-0 flex-1 space-y-2 overflow-auto p-2.5">
                {cards.length === 0 && <div className="px-1 py-6 text-center text-[12px] text-muted">Nothing here</div>}
                {cards.map((card) => (
                  <Card key={card.id} card={card} look={state.bots.find((b) => b.id === card.botId)?.look} onDismiss={() => void agent.stub.dismissCard(card.id)} />
                ))}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}

function Card({ card, look, onDismiss }: { card: MissionCard; look?: BotLook; onDismiss: () => void }) {
  const base = useBase()
  const Icon = SOURCE_ICON[card.source]
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => navigate(`${base}/bots/${encodeURIComponent(card.botId)}`)}
      onKeyDown={(e) => e.key === "Enter" && navigate(`${base}/bots/${encodeURIComponent(card.botId)}`)}
      className={cx(
        "group cursor-pointer rounded-lg border bg-raised px-3 py-2.5 transition-[border-color,box-shadow] duration-150 hover:shadow-[0_2px_8px_-4px_rgba(0,0,0,0.12)]",
        card.column === "needs_attention" ? "border-warn-line" : "border-line hover:border-line-strong"
      )}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 text-[13px] leading-snug font-medium text-ink">{card.title}</div>
        <IconButton
          label="Dismiss"
          className="-mt-1 -mr-1.5 size-6 opacity-0 group-hover:opacity-100 focus:opacity-100"
          onClick={(e) => {
            e.stopPropagation()
            onDismiss()
          }}
        >
          <X size={12} />
        </IconButton>
      </div>
      {card.detail && <div className="mt-1 line-clamp-2 text-[12px] text-ink-2">{card.detail}</div>}
      <div className="mt-2 flex items-center gap-1.5 text-[11.5px] text-muted">
        <BotAvatar id={card.botId} look={look} size={18} />
        <span className="truncate text-ink-2">{card.botName}</span>
        <span className="ml-auto flex shrink-0 items-center gap-1.5">
          <Icon size={12} />
          {relativeTime(card.updatedAt)}
        </span>
      </div>
    </div>
  )
}
