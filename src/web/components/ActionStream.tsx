import { memo, useEffect, useLayoutEffect, useRef, useState } from "react"
import type { UIMessage } from "ai"
import { Markdown } from "../lib/markdown"
import {
  ArrowUp,
  Check,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CircleSlash,
  Globe,
  KeyRound,
  LoaderCircle,
  Settings2,
  ShieldQuestion,
  Square,
  Terminal,
  X,
} from "lucide-react"
import { ACTION_LABEL, STATUS_LABEL } from "@/shared/protocol"
import { TAKEOVER_TOOL, MONO_FIELDS, approvalCard, toolSummary, toolFields, toolTitle } from "@/shared/tools"
import { useBot } from "../lib/bot-context"
import { useHub } from "../lib/hub-context"
import { summarizeOutput, relativeTime } from "../lib/format"
import { Button, Chip, IconButton, Mono, cx } from "../lib/ui"
import { BotSettings } from "./BotSettings"
import { BotAvatar } from "./BotAvatar"

// ── Message parts ───────────────────────────────────────────────────────

interface ToolPart {
  type: string
  toolCallId: string
  toolName: string
  state: string
  input?: unknown
  output?: unknown
  errorText?: string
  approval?: { id: string; approved?: boolean; reason?: string }
}

function asToolPart(part: UIMessage["parts"][number]): ToolPart | null {
  const p = part as unknown as Partial<ToolPart> & { type: string }
  if (p.type === "dynamic-tool") return { ...(p as ToolPart), toolName: p.toolName ?? "tool" }
  if (p.type.startsWith("tool-")) return { ...(p as ToolPart), toolName: p.type.slice(5) }
  return null
}

type Block =
  | { kind: "text"; key: string; text: string }
  | { kind: "steps"; key: string; steps: ToolPart[] }
  | { kind: "approval"; key: string; part: ToolPart }

/** Group an assistant message: text, runs of tool steps, and approval cards (always visible). */
function blocksOf(message: UIMessage): Block[] {
  const out: Block[] = []
  message.parts.forEach((part, i) => {
    if (part.type === "text") {
      if (part.text.trim()) out.push({ kind: "text", key: `${message.id}-t${i}`, text: part.text })
      return
    }
    const tool = asToolPart(part)
    if (!tool) return
    if (tool.state === "approval-requested") {
      out.push({ kind: "approval", key: tool.toolCallId, part: tool })
      return
    }
    const last = out[out.length - 1]
    if (last?.kind === "steps") last.steps.push(tool)
    else out.push({ kind: "steps", key: `${message.id}-s${i}`, steps: [tool] })
  })
  return out
}

function userText(message: UIMessage) {
  return message.parts.map((p) => (p.type === "text" ? p.text : "")).join("\n").trim()
}

function originOf(message: UIMessage) {
  return ((message.metadata ?? {}) as { origin?: string }).origin
}

// ── Stream ──────────────────────────────────────────────────────────────

export function ActionStream() {
  const { state, chat, busy } = useBot()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const pinned = useRef(true)

  // Keep the newest step in view unless the user scrolled up. Content keeps
  // growing after a render (markdown, tables, expanding steps), so follow
  // size changes too, not just new messages.
  useLayoutEffect(() => {
    const el = scroller.current
    if (el && pinned.current) el.scrollTop = el.scrollHeight
  }, [chat.messages])
  useEffect(() => {
    const el = scroller.current
    const content = el?.firstElementChild
    if (!el || !content) return
    const ro = new ResizeObserver(() => {
      if (pinned.current) el.scrollTop = el.scrollHeight
    })
    ro.observe(content)
    return () => ro.disconnect()
  }, [])

  return (
    <section className="flex h-full min-w-0 flex-col bg-panel">
      <header className="flex items-center gap-3 border-b border-divider px-5 py-3">
        {state ? (
          <>
            <BotAvatar id={state.id} look={state.look} size={32} status={state.status} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <h1 className="truncate text-[15px] font-semibold tracking-[-0.015em]">{state.name}</h1>
                <span className="shrink-0 text-[12px] text-muted">{STATUS_LABEL[state.status]}</span>
              </div>
              <p className="truncate text-[12.5px] text-ink-2">{state.activeTask || state.role || "No job description yet"}</p>
            </div>
            <IconButton label="Bot settings" onClick={() => setSettingsOpen(true)}>
              <Settings2 size={16} />
            </IconButton>
          </>
        ) : (
          <div className="h-9 w-40 animate-pulse rounded bg-hover" />
        )}
      </header>

      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget
          pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
        }}
        className="min-h-0 flex-1 overflow-y-auto"
      >
        <div className="mx-auto max-w-[720px] px-6 py-6">
          {chat.messages.length === 0 && state && <Starter name={state.name} role={state.role} />}
          <ol className="space-y-6">
            {chat.messages.map((m) => (
              <li key={m.id}>{m.role === "user" ? <UserTurn message={m} /> : <AssistantTurn message={m} />}</li>
            ))}
          </ol>
          {busy && <Thinking />}
          {chat.error && (
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-[12.5px] text-danger">
              <CircleAlert size={14} className="mt-0.5 shrink-0" />
              <span>{chat.error.message || "Something went wrong."}</span>
            </div>
          )}
        </div>
      </div>

      <Composer />
      {state && <BotSettings open={settingsOpen} onClose={() => setSettingsOpen(false)} />}
    </section>
  )
}

function Starter({ name, role }: { name: string; role: string }) {
  const { chat } = useBot()
  const ideas = [
    "Read the Cloudflare Agents docs and save a one-page summary to /workspace",
    "Every weekday at 9, check Hacker News for posts about AI agents",
    "Sign in to GitHub and list my open pull requests",
  ]
  return (
    <div className="mb-8">
      <div className="font-display text-[24px] leading-tight font-semibold tracking-[-0.035em]">{name} is ready.</div>
      <p className="mt-1.5 max-w-[52ch] text-[13.5px] text-ink-2">
        {role || "Give it a job in plain words."} It has a workspace, a sandboxed shell and a browser. Risky steps come to you as cards.
      </p>
      <div className="mt-4 space-y-1.5">
        {ideas.map((idea) => (
          <button
            key={idea}
            type="button"
            onClick={() => void chat.sendMessage({ text: idea })}
            className="flex w-full items-center gap-2 rounded-lg border border-line px-3 py-2 text-left text-[13px] text-ink-2 transition-colors duration-150 hover:border-line-strong hover:bg-canvas hover:text-ink"
          >
            <ChevronRight size={14} className="shrink-0 text-muted" />
            {idea}
          </button>
        ))}
      </div>
    </div>
  )
}

function UserTurn({ message }: { message: UIMessage }) {
  const origin = originOf(message)
  const text = userText(message)
  if (origin === "routine" || origin === "webhook") {
    return (
      <div className="flex items-center gap-2 text-[12px] text-muted">
        <span className="h-px flex-1 bg-divider" />
        <span className="font-medium text-ink-2">{origin === "routine" ? "Routine" : "Webhook"}</span>
        <span className="max-w-[46ch] truncate">{text.replace(/^\[(routine|webhook)\]\s*/i, "").split("\n")[0]}</span>
        <span className="h-px flex-1 bg-divider" />
      </div>
    )
  }
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] rounded-2xl rounded-br-md bg-raised px-4 py-2.5 text-[14px] leading-relaxed whitespace-pre-wrap text-ink">
        {text}
      </div>
    </div>
  )
}

const AssistantTurn = memo(function AssistantTurn({ message }: { message: UIMessage }) {
  const blocks = blocksOf(message)
  if (blocks.length === 0) return null
  return (
    <div className="space-y-3">
      {blocks.map((b) =>
        b.kind === "text" ? (
          <div key={b.key} className="prose-k">
            <Markdown>{b.text}</Markdown>
          </div>
        ) : b.kind === "steps" ? (
          <Steps key={b.key} steps={b.steps} />
        ) : (
          <ApprovalCard key={b.key} part={b.part} />
        )
      )}
    </div>
  )
})

function Thinking() {
  return (
    <div className="mt-5 flex items-center gap-2 text-[12.5px] text-muted">
      <span className="flex gap-1">
        {[0, 1, 2].map((i) => (
          <span key={i} className="size-1 animate-pulse rounded-full bg-muted" style={{ animationDelay: `${i * 150}ms` }} />
        ))}
      </span>
      Working
    </div>
  )
}

// ── Tool steps ──────────────────────────────────────────────────────────

function stepIcon(step: ToolPart) {
  if (step.state === "output-error") return <CircleAlert size={13} className="text-danger" />
  if (step.state === "output-denied") return <CircleSlash size={13} className="text-muted" />
  if (step.state === "output-available") return <Check size={13} className="text-dot-working" />
  return <LoaderCircle size={13} className="animate-spin text-muted" />
}

/** A run of tool calls, collapsed to one summary line until opened. */
function Steps({ steps }: { steps: ToolPart[] }) {
  const running = steps.some((s) => s.state === "input-streaming" || s.state === "input-available" || s.state === "approval-responded")
  const [open, setOpen] = useState(false)
  const last = steps[steps.length - 1]
  const failed = steps.filter((s) => s.state === "output-error").length
  return (
    <div className="rounded-xl border border-line bg-raised/50">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-[13px] text-ink-2 transition-colors duration-150 hover:text-ink"
      >
        <ChevronRight size={14} className={cx("shrink-0 text-muted transition-transform duration-200", open && "rotate-90")} />
        {running ? <LoaderCircle size={13} className="shrink-0 animate-spin text-muted" /> : <Terminal size={13} className="shrink-0 text-muted" />}
        <span className="min-w-0 flex-1 truncate">
          {running ? toolSummary(last.toolName, last.input) : `${steps.length} step${steps.length === 1 ? "" : "s"}`}
          {!running && <span className="text-muted"> · {[...new Set(steps.map((s) => toolTitle(s.toolName)))].slice(0, 3).join(", ")}</span>}
        </span>
        {failed > 0 && <Chip className="text-danger">{failed} failed</Chip>}
      </button>
      <div className={cx("grid transition-[grid-template-rows] duration-200 ease-out", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
        <div className="overflow-hidden">
          <ol className="border-t border-line px-3.5 py-1.5">
            {steps.map((s) => (
              <StepRow key={s.toolCallId} step={s} />
            ))}
          </ol>
        </div>
      </div>
    </div>
  )
}

function StepRow({ step }: { step: ToolPart }) {
  const { openFile } = useBot()
  const [open, setOpen] = useState(false)
  const fields = toolFields(step.toolName, step.input)
  const result = step.state === "output-available" ? summarizeOutput(step.output) : step.state === "output-error" ? { error: step.errorText } : {}
  const path = fields.find(([label]) => label === "Path")?.[1]
  return (
    <li className="py-1.5">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-2.5 text-left text-[13px]">
        <span className="flex size-4 shrink-0 items-center justify-center">{stepIcon(step)}</span>
        <span className="font-medium text-ink">{toolTitle(step.toolName)}</span>
        {fields[0] && <Mono className="min-w-0 flex-1 truncate text-[11.5px] text-muted">{fields[0][1].split("\n")[0]}</Mono>}
        {step.state === "output-denied" && <span className="text-[11.5px] text-muted">denied</span>}
      </button>
      {open && (
        <div className="mt-1.5 ml-6 space-y-1.5 text-[12px]">
          {fields.length > 1 && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
              {fields.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-muted">{label}</dt>
                  <dd className={cx("min-w-0 break-words text-ink-2", MONO_FIELDS.has(label) && "font-mono text-[11.5px]")}>{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {result.text && <div className="text-ink-2">{result.text}</div>}
          {result.error && <div className="text-danger">{result.error}</div>}
          {result.pre && (
            <pre className="max-h-56 overflow-auto rounded-md border border-line bg-panel p-2 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-ink-2">
              {result.pre}
            </pre>
          )}
          {path && step.state === "output-available" && step.toolName !== "delete" && (
            <button type="button" onClick={() => openFile(path)} className="text-[12px] font-medium text-ink underline decoration-line underline-offset-2 hover:decoration-ink">
              Open in workspace
            </button>
          )}
        </div>
      )}
    </li>
  )
}

// ── Approval cards ──────────────────────────────────────────────────────

/** Fields shown as a code block: commands and scripts. */
const CODE_FIELDS = new Set(["Command", "Code", "Script"])

/**
 * A command or script. Lines wrap only at spaces, never inside a token, so
 * flags like --format and paths stay whole; very long tokens scroll.
 */
function CodeText({ value }: { value: string }) {
  return (
    <pre className="max-h-48 overflow-auto rounded-lg border border-line bg-code px-3 py-2 font-mono text-[12px] leading-[1.6] text-ink">
      {value.split("\n").map((line, i) => (
        <div key={i} className="whitespace-normal">
          {line.split(/(\s+)/).map((tok, j) =>
            /^\s+$/.test(tok) ? " " : (
              <span key={j} className="whitespace-pre">
                {tok}
              </span>
            )
          )}
          {line === "" && "\u00a0"}
        </div>
      ))}
    </pre>
  )
}

function ApprovalCard({ part }: { part: ToolPart }) {
  const { chat, agent, setCanvasTab, state } = useBot()
  const [sending, setSending] = useState<"yes" | "no" | null>(null)
  const card = approvalCard(part.toolName, part.toolCallId, part.approval?.id ?? "", part.input)
  const takeover = part.toolName === TAKEOVER_TOOL
  const answered = Boolean(sending)

  const respond = async (approved: boolean) => {
    if (!part.approval?.id || answered) return
    setSending(approved ? "yes" : "no")
    if (takeover) {
      await (approved ? agent.stub.finishTakeover() : agent.stub.cancelTakeover()).catch(() => undefined)
    }
    void chat.addToolApprovalResponse({ id: part.approval.id, approved, reason: approved ? undefined : "The user declined." })
  }

  const label = card.actionClass === "takeover" ? "Your turn" : `Needs approval · ${ACTION_LABEL[card.actionClass].title}`

  return (
    <div
      className={cx(
        "overflow-hidden rounded-xl border bg-raised shadow-[0_12px_32px_-20px_rgba(0,0,0,0.8)]",
        takeover ? "border-warn-line" : "border-line"
      )}
    >
      <div className={cx("flex items-center gap-2 border-b px-4 py-2.5", takeover ? "border-warn-line bg-warn-soft" : "border-line bg-panel/60")}>
        {takeover ? <KeyRound size={14} className="text-warn" /> : <ShieldQuestion size={14} className="text-warn" />}
        <span className="text-[12px] font-medium text-warn">{label}</span>
      </div>
      <div className="px-4 py-3">
        <div className="text-[15px] font-semibold tracking-[-0.015em]">{card.title}</div>
        {card.fields.length > 0 && (
          <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 gap-y-2 text-[13px]">
            {card.fields.map(([labelText, value]) => (
              <div key={labelText} className="contents">
                <dt className="text-muted">{labelText}</dt>
                <dd className="min-w-0 text-ink">
                  {CODE_FIELDS.has(labelText) ? (
                    <CodeText value={value} />
                  ) : MONO_FIELDS.has(labelText) ? (
                    <span className="font-mono text-[12px] break-all">{value}</span>
                  ) : (
                    <span className="break-words">{value}</span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {takeover && (
          <p className="mt-2 text-[12.5px] text-ink-2">
            Open the browser on the right, sign in yourself, then press I'm done. Your password never goes to the bot.
          </p>
        )}
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-line bg-panel/60 px-4 py-2.5">
        {takeover ? (
          <>
            <Button size="sm" variant="ghost" disabled={answered} onClick={() => void respond(false)}>
              <X size={13} /> Cancel
            </Button>
            {state?.browser.phase === "needs_login" && (
              <Button
                size="sm"
                disabled={answered}
                onClick={() => {
                  setCanvasTab("browser")
                  void agent.stub.beginTakeover()
                }}
              >
                <Globe size={13} /> Open browser
              </Button>
            )}
            <Button size="sm" variant="primary" disabled={answered} onClick={() => void respond(true)}>
              <CircleCheck size={13} /> {sending === "yes" ? "Handing back" : "I'm done"}
            </Button>
          </>
        ) : (
          <>
            <Button size="sm" variant="ghost" disabled={answered} onClick={() => void respond(false)}>
              {sending === "no" ? "Denied" : "Deny"}
            </Button>
            <Button size="sm" variant="primary" disabled={answered} onClick={() => void respond(true)}>
              {sending === "yes" ? "Approved" : "Approve"}
            </Button>
          </>
        )}
      </div>
    </div>
  )
}

// ── Composer ────────────────────────────────────────────────────────────

function Composer() {
  const { chat, busy, state, botId } = useBot()
  const { state: hub, bridgeLog } = useHub()
  const [text, setText] = useState("")
  const area = useRef<HTMLTextAreaElement>(null)
  const log = bridgeLog[botId]

  useEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = "0px"
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`
  }, [text])

  const send = () => {
    const value = text.trim()
    if (!value || busy) return
    setText("")
    void chat.sendMessage({ text: value, metadata: { origin: "chat", at: Date.now() } })
  }

  const local = state?.bridge.preferLocal && hub.bridge.online && hub.bridge.clis.includes(state.bridge.cli)

  return (
    <div className="border-t border-divider bg-panel px-5 pt-3 pb-4">
      {log && !log.done && (
        <div className="mx-auto mb-2 max-w-[720px] overflow-hidden rounded-lg border border-line">
          <div className="flex items-center gap-2 border-b border-divider bg-canvas px-3 py-1.5 text-[11.5px] text-ink-2">
            <LoaderCircle size={12} className="animate-spin" /> Running on your machine
          </div>
          <pre className="max-h-32 overflow-auto bg-panel px-3 py-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-ink-2">
            {log.text.slice(-3000)}
          </pre>
        </div>
      )}
      <div className="mx-auto max-w-[720px]">
        <div className="flex items-end gap-2 rounded-xl border border-line bg-raised px-3.5 py-2.5 transition-colors duration-150 focus-within:border-line-focus">
          <textarea
            ref={area}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                send()
              }
            }}
            placeholder={state ? `Give ${state.name} a task` : "Connecting"}
            disabled={!state}
            aria-label="Message"
            className="max-h-[200px] min-h-[24px] flex-1 resize-none bg-transparent py-0.5 text-[14px] leading-6 text-ink outline-none placeholder:text-muted"
          />
          {busy ? (
            <IconButton label="Stop" onClick={() => void chat.stop()} className="bg-ink text-canvas hover:bg-ink-hover hover:text-canvas">
              <Square size={12} fill="currentColor" />
            </IconButton>
          ) : (
            <IconButton
              label="Send"
              onClick={send}
              disabled={!text.trim()}
              className="bg-accent text-on-accent hover:bg-accent-hover hover:text-on-accent disabled:bg-line disabled:text-muted"
            >
              <ArrowUp size={14} />
            </IconButton>
          )}
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-3 px-1 text-[11.5px] whitespace-nowrap text-muted">
          <span className="min-w-0 truncate">
            {local ? (
              <>
                Heavy work goes to <Mono className="text-[11px] text-ink-2">{state?.bridge.cli}</Mono> on your machine
              </>
            ) : (
              "Enter to send, Shift+Enter for a new line"
            )}
          </span>
          {state?.webhook.lastDecision && (
            <span className="shrink-0" title={state.webhook.lastDecision.reason}>
              Webhook {state.webhook.lastDecision.verdict === "WAKE" ? "woke it" : "ignored"} · {relativeTime(state.webhook.lastDecision.at)}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
