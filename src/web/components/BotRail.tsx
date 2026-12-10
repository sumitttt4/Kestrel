import { useState } from "react"
import { Plus, LoaderCircle } from "lucide-react"
import { STATUS_LABEL } from "@/shared/protocol"
import type { BotSummary } from "@/shared/protocol"
import { useHub } from "../lib/hub-context"
import { linkProps, navigate, useBase } from "../lib/router"
import { Button, SectionLabel, StatusDot, TextArea, TextInput, cx } from "../lib/ui"
import { initials } from "../lib/format"

/** Left rail: the roster with live status dots, each bot's active task, and "+ New Bot". */
export function BotRail({ activeId }: { activeId?: string }) {
  const { state, live } = useHub()
  const [creating, setCreating] = useState(false)
  const attention = state.bots.filter((b) => b.status === "needs_approval" || b.status === "needs_login").length

  return (
    <aside className="flex h-full min-w-0 flex-col bg-canvas">
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <SectionLabel>Teammates</SectionLabel>
        {attention > 0 && (
          <span className="rounded-full bg-warn-soft px-1.5 py-px text-[11px] font-medium text-warn ring-1 ring-warn-line">
            {attention} waiting
          </span>
        )}
      </div>
      <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-2" aria-label="Bots">
        {!live && state.bots.length === 0 && (
          <div className="flex items-center gap-2 px-2 py-3 text-[12.5px] text-muted">
            <LoaderCircle size={14} className="animate-spin" /> Connecting
          </div>
        )}
        {live && state.bots.length === 0 && !creating && (
          <div className="mx-2 mt-1 rounded-lg border border-dashed border-line px-3 py-4 text-[12.5px] text-ink-2">
            No teammates yet. Make one and give it a job.
          </div>
        )}
        <ul className="space-y-px">
          {state.bots.map((bot) => (
            <li key={bot.id}>
              <BotRow bot={bot} active={bot.id === activeId} />
            </li>
          ))}
        </ul>
      </nav>
      <div className="border-t border-divider p-3">
        {creating ? (
          <NewBotForm onDone={() => setCreating(false)} />
        ) : (
          <Button className="w-full justify-start" onClick={() => setCreating(true)} disabled={!live}>
            <Plus size={14} /> New Bot
          </Button>
        )}
      </div>
    </aside>
  )
}

function BotRow({ bot, active }: { bot: BotSummary; active: boolean }) {
  const base = useBase()
  const waiting = bot.status === "needs_approval" || bot.status === "needs_login"
  return (
    <a
      {...linkProps(`${base}/bots/${encodeURIComponent(bot.id)}`)}
      aria-current={active ? "page" : undefined}
      className={cx(
        "group flex items-start gap-2.5 rounded-lg px-2 py-2 transition-colors duration-150",
        active ? "bg-raised ring-1 ring-line" : "hover:bg-hover"
      )}
    >
      <span className="relative mt-px flex size-7 shrink-0 items-center justify-center rounded-md border border-line bg-raised text-[11px] font-semibold text-ink">
        {initials(bot.name)}
        <span className="absolute -right-[3px] -bottom-[3px] flex rounded-full ring-2 ring-canvas">
          <StatusDot status={bot.status} />
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[13px] font-medium text-ink">{bot.name}</span>
        </span>
        <span className={cx("block truncate text-[12px]", waiting ? "text-warn" : "text-ink-2")}>
          {bot.activeTask && bot.status === "working" ? bot.activeTask : waiting ? STATUS_LABEL[bot.status] : bot.role || STATUS_LABEL[bot.status]}
        </span>
      </span>
    </a>
  )
}

function NewBotForm({ onDone }: { onDone: () => void }) {
  const base = useBase()
  const { agent } = useHub()
  const [name, setName] = useState("")
  const [role, setRole] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    setError(null)
    try {
      const bot = await agent.stub.createBot({ name, role })
      onDone()
      navigate(`${base}/bots/${encodeURIComponent(bot.id)}`)
    } catch (err) {
      setError(String(err instanceof Error ? err.message : err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <TextInput autoFocus placeholder="Name, e.g. Scout" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
      <TextArea
        rows={2}
        placeholder="Its job, e.g. Watch competitor pricing pages and flag changes"
        value={role}
        onChange={(e) => setRole(e.target.value)}
      />
      {error && <div className="text-[12px] text-danger">{error}</div>}
      <div className="flex gap-2">
        <Button type="submit" variant="primary" size="sm" disabled={busy || !name.trim()} className="flex-1">
          {busy ? "Creating" : "Create"}
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
