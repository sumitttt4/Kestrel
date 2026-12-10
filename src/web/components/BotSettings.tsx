import { useEffect, useState } from "react"
import { Copy, Pause, Play, RefreshCw, Trash2, Zap } from "lucide-react"
import { ACTION_CLASSES, ACTION_LABEL, CLI_NAMES } from "@/shared/protocol"
import type { ActionClass, CliName, PermissionLevel, Routine } from "@/shared/protocol"
import { useBot } from "../lib/bot-context"
import { useHub } from "../lib/hub-context"
import { navigate, useBase } from "../lib/router"
import { relativeTime } from "../lib/format"
import { Button, Chip, Drawer, IconButton, Mono, SectionLabel, Segmented, TextArea, TextInput, cx } from "../lib/ui"
import { BotLookPicker, lookFor } from "./BotAvatar"

const LEVELS = [
  { value: "allow", label: "Allow" },
  { value: "ask_first", label: "Ask first" },
  { value: "block", label: "Block" },
] as const

/** Plain-words label for a routine's schedule. */
export function scheduleLabel(schedule: Routine["schedule"]) {
  if (schedule.kind === "every") {
    const m = Math.round(schedule.seconds / 60)
    return m % 60 === 0 ? `Every ${m / 60 === 1 ? "hour" : `${m / 60} hours`}` : `Every ${m} min`
  }
  return `Cron ${schedule.cron} (UTC)`
}

export function BotSettings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const base = useBase()
  const { state, agent, botId } = useBot()
  const { agent: hub, state: hubState } = useHub()
  if (!state) return null

  return (
    <Drawer open={open} onClose={onClose} title={`${state.name} settings`} subtitle="Changes save as you make them">
      <div className="divide-y divide-divider">
        <Identity key={`${botId}-id`} />

        <section className="px-5 py-5">
          <SectionLabel>Permissions</SectionLabel>
          <p className="mt-1 text-[12.5px] text-ink-2">What {state.name} may do on its own. Ask first pauses the step for an Approval Card.</p>
          <ul className="mt-3 space-y-2.5">
            {ACTION_CLASSES.map((cls) => (
              <li key={cls} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[13px] font-medium">{ACTION_LABEL[cls].title}</div>
                  <div className="truncate text-[12px] text-muted">{ACTION_LABEL[cls].detail}</div>
                </div>
                <Segmented
                  size="sm"
                  value={state.rules[cls]}
                  options={LEVELS}
                  onChange={(level: PermissionLevel) => void agent.stub.setRule(cls as ActionClass, level)}
                />
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-[13px] font-medium">Step limit per turn</div>
              <div className="text-[12px] text-muted">The loop guard stops a turn after this many model steps</div>
            </div>
            <StepInput value={state.maxSteps} onCommit={(n) => void agent.stub.updateSettings({ maxSteps: n })} />
          </div>
        </section>

        <section className="px-5 py-5">
          <SectionLabel>Local CLI bridge</SectionLabel>
          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[13px] font-medium">Prefer my local CLI for heavy work</div>
              <div className="text-[12px] text-muted">
                {hubState.bridge.online
                  ? `Bridge online on ${hubState.bridge.host ?? "your machine"}`
                  : "Bridge offline: turns use Cloudflare AI Gateway"}
              </div>
            </div>
            <Segmented
              size="sm"
              value={state.bridge.preferLocal ? "on" : "off"}
              options={[
                { value: "off", label: "Off" },
                { value: "on", label: "On" },
              ]}
              onChange={(v) => void agent.stub.updateSettings({ bridge: { preferLocal: v === "on" } })}
            />
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="text-[13px] font-medium">CLI</div>
            <Segmented
              size="sm"
              value={state.bridge.cli}
              options={CLI_NAMES.map((c) => ({
                value: c,
                label: <span className={cx("font-mono text-[11.5px]", hubState.bridge.online && !hubState.bridge.clis.includes(c) && "opacity-40")}>{c}</span>,
              }))}
              onChange={(cli: CliName) => void agent.stub.updateSettings({ bridge: { cli } })}
            />
          </div>
        </section>

        <Routines />
        <Webhook />

        <section className="px-5 py-5">
          <SectionLabel>Danger zone</SectionLabel>
          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="text-[12.5px] text-ink-2">Delete {state.name}, its chat, files and routines.</div>
            <Button
              variant="danger"
              size="sm"
              onClick={async () => {
                if (!window.confirm(`Delete ${state.name}? This removes its chat, workspace and routines.`)) return
                onClose()
                navigate(base, { replace: true })
                await hub.stub.deleteBot(botId)
              }}
            >
              <Trash2 size={13} /> Delete
            </Button>
          </div>
        </section>
      </div>
    </Drawer>
  )
}

function Identity() {
  const { state, agent } = useBot()
  const [name, setName] = useState(state?.name ?? "")
  const [role, setRole] = useState(state?.role ?? "")
  useEffect(() => {
    setName(state?.name ?? "")
    setRole(state?.role ?? "")
  }, [state?.name, state?.role])
  if (!state) return null
  const dirty = name.trim() !== state.name || role.trim() !== state.role
  return (
    <section className="space-y-3 px-5 py-5">
      <SectionLabel>Identity</SectionLabel>
      <BotLookPicker value={lookFor(state.id, state.look)} onChange={(look) => void agent.stub.updateSettings({ look })} />
      <label className="block">
        <span className="mb-1 block text-[12px] text-ink-2">Name</span>
        <TextInput value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
      </label>
      <label className="block">
        <span className="mb-1 block text-[12px] text-ink-2">Job</span>
        <TextArea rows={3} value={role} onChange={(e) => setRole(e.target.value)} maxLength={600} />
      </label>
      <div className="flex justify-end">
        <Button size="sm" variant="primary" disabled={!dirty || !name.trim()} onClick={() => void agent.stub.updateSettings({ name, role })}>
          Save
        </Button>
      </div>
    </section>
  )
}

function StepInput({ value, onCommit }: { value: number; onCommit: (n: number) => void }) {
  const [draft, setDraft] = useState(String(value))
  useEffect(() => setDraft(String(value)), [value])
  return (
    <TextInput
      type="number"
      min={4}
      max={64}
      mono
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const n = Number(draft)
        if (Number.isFinite(n) && n !== value) onCommit(n)
        else setDraft(String(value))
      }}
      className="w-20 text-right"
    />
  )
}

function Routines() {
  const { state, agent } = useBot()
  const [task, setTask] = useState("")
  const [kind, setKind] = useState<"every" | "cron">("every")
  const [minutes, setMinutes] = useState("60")
  const [cron, setCron] = useState("0 9 * * 1-5")
  const [gatekeeper, setGatekeeper] = useState(true)
  const [error, setError] = useState<string | null>(null)
  if (!state) return null

  const add = async () => {
    setError(null)
    try {
      const schedule: Routine["schedule"] =
        kind === "every" ? { kind: "every", seconds: Math.max(1, Number(minutes) || 60) * 60 } : { kind: "cron", cron: cron.trim() }
      await agent.stub.addRoutine({ task, schedule, gatekeeper })
      setTask("")
    } catch (err) {
      setError(String(err instanceof Error ? err.message : err))
    }
  }

  return (
    <section className="px-5 py-5">
      <SectionLabel>Routines</SectionLabel>
      <p className="mt-1 text-[12.5px] text-ink-2">Scheduled work. With the gatekeeper on, a cheap background model checks first and only wakes the bot when there is something to do.</p>
      {state.routines.length > 0 && (
        <ul className="mt-3 divide-y divide-divider rounded-lg border border-line">
          {state.routines.map((r) => (
            <li key={r.id} className="flex items-start gap-2 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className={cx("text-[13px]", !r.enabled && "text-muted line-through")}>{r.task}</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
                  <span>{scheduleLabel(r.schedule)}</span>
                  {r.gatekeeper && <Chip>Gatekeeper</Chip>}
                  {r.lastRunAt && <span>Ran {relativeTime(r.lastRunAt)}</span>}
                </div>
                {r.lastDecision && (
                  <div className="mt-1 text-[11.5px] text-ink-2">
                    <Mono className={cx("text-[10.5px]", r.lastDecision.verdict === "WAKE" ? "text-dot-working" : "text-muted")}>{r.lastDecision.verdict}</Mono>{" "}
                    {r.lastDecision.reason}
                  </div>
                )}
              </div>
              <IconButton label="Run now" onClick={() => void agent.stub.runRoutineNow(r.id)}>
                <Zap size={14} />
              </IconButton>
              <IconButton label={r.enabled ? "Pause" : "Resume"} onClick={() => void agent.stub.setRoutineEnabled(r.id, !r.enabled)}>
                {r.enabled ? <Pause size={14} /> : <Play size={14} />}
              </IconButton>
              <IconButton label="Remove" onClick={() => void agent.stub.removeRoutine(r.id)}>
                <Trash2 size={14} />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 space-y-2 rounded-lg border border-dashed border-line p-3">
        <TextInput placeholder="What to do, e.g. Check the status page for incidents" value={task} onChange={(e) => setTask(e.target.value)} />
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            size="sm"
            value={kind}
            options={[
              { value: "every", label: "Interval" },
              { value: "cron", label: "Cron" },
            ]}
            onChange={setKind}
          />
          {kind === "every" ? (
            <label className="flex items-center gap-1.5 text-[12px] text-ink-2">
              every
              <TextInput mono type="number" min={1} value={minutes} onChange={(e) => setMinutes(e.target.value)} className="w-16" />
              min
            </label>
          ) : (
            <TextInput mono value={cron} onChange={(e) => setCron(e.target.value)} className="w-36" aria-label="Cron (UTC)" />
          )}
          <label className="ml-auto flex items-center gap-1.5 text-[12px] text-ink-2">
            <input type="checkbox" checked={gatekeeper} onChange={(e) => setGatekeeper(e.target.checked)} className="accent-[#ededed]" />
            Gatekeeper
          </label>
        </div>
        {error && <div className="text-[12px] text-danger">{error}</div>}
        <div className="flex justify-end">
          <Button size="sm" variant="primary" disabled={!task.trim()} onClick={() => void add()}>
            Add routine
          </Button>
        </div>
      </div>
    </section>
  )
}

function Webhook() {
  const { state, agent } = useBot()
  const [path, setPath] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  if (!state) return null
  const url = path ? `${window.location.origin}${path}` : null

  return (
    <section className="px-5 py-5">
      <SectionLabel>Webhook</SectionLabel>
      <p className="mt-1 text-[12.5px] text-ink-2">
        POST events here. The gatekeeper reads each one and answers <Mono className="text-[11px]">IGNORE</Mono> or <Mono className="text-[11px]">WAKE</Mono> with a one-line reason.
      </p>
      {state.webhook.enabled && url ? (
        <div className="mt-3 space-y-2">
          <div className="flex items-center gap-1 rounded-md border border-line bg-canvas py-1 pr-1 pl-2.5">
            <Mono className="min-w-0 flex-1 truncate text-ink-2">{url}</Mono>
            <IconButton
              label={copied ? "Copied" : "Copy URL"}
              onClick={() => {
                void navigator.clipboard.writeText(url)
                setCopied(true)
                setTimeout(() => setCopied(false), 1200)
              }}
            >
              <Copy size={13} />
            </IconButton>
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={async () => setPath((await agent.stub.rotateWebhook()).path)}>
              <RefreshCw size={13} /> New secret
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                await agent.stub.disableWebhook()
                setPath(null)
              }}
            >
              Turn off
            </Button>
          </div>
        </div>
      ) : (
        <Button size="sm" className="mt-3" onClick={async () => setPath((await agent.stub.getWebhook()).path)}>
          {state.webhook.enabled ? "Show URL" : "Turn on webhook"}
        </Button>
      )}
      {state.webhook.lastDecision && (
        <div className="mt-3 rounded-md border border-line px-3 py-2 text-[12px]">
          <div className="text-muted">Last event · {relativeTime(state.webhook.lastEventAt)}</div>
          <div className="mt-0.5 text-ink">
            <Mono className={cx("text-[11px]", state.webhook.lastDecision.verdict === "WAKE" ? "text-dot-working" : "text-muted")}>
              {state.webhook.lastDecision.verdict}
            </Mono>{" "}
            {state.webhook.lastDecision.reason}
          </div>
        </div>
      )}
    </section>
  )
}
