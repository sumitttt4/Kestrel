import { useCallback, useEffect, useMemo, useState } from "react"
import { ChevronDown, ChevronRight, ExternalLink, File, FileCode, Folder, Globe, Hand, Power, RefreshCw } from "lucide-react"
import type { ArtifactRef, FileContent, FileNode } from "@/shared/protocol"
import { PHASE_LABEL, liveViewFresh, needsHuman } from "@/shared/takeover"
import { useBot } from "../lib/bot-context"
import type { CanvasTab } from "../lib/bot-context"
import { relativeTime } from "../lib/format"
import { Button, Empty, IconButton, Mono, Segmented, cx } from "../lib/ui"
import { Dots } from "../lib/shaders"
import { Markdown } from "../lib/markdown"

const TABS: readonly { value: CanvasTab; label: string }[] = [
  { value: "browser", label: "Browser" },
  { value: "workspace", label: "Workspace" },
  { value: "artifacts", label: "Artifacts" },
]

/** The right pane: what the bot sees and makes. */
export function LiveCanvas() {
  const { state, canvasTab, setCanvasTab } = useBot()
  const phase = state?.browser.phase ?? "idle"
  const handoff = needsHuman(phase)

  // Focus shift: when the bot needs a sign-in, the browser comes forward.
  useEffect(() => {
    if (handoff) setCanvasTab("browser")
  }, [handoff, setCanvasTab])

  return (
    <div className={cx("flex h-full flex-col bg-panel transition-shadow duration-300", handoff && "shadow-[inset_0_0_0_2px_var(--color-dot-attention)]")}>
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-divider px-3">
        <Segmented size="sm" value={canvasTab} options={TABS} onChange={setCanvasTab} />
        {state && state.artifacts.length > 0 && canvasTab !== "artifacts" && (
          <button className="text-[12px] text-ink-2 hover:text-ink" onClick={() => setCanvasTab("artifacts")}>
            {state.artifacts.length} changed
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1">
        {canvasTab === "browser" && <BrowserView />}
        {canvasTab === "workspace" && <WorkspaceView />}
        {canvasTab === "artifacts" && <ArtifactsView />}
      </div>
    </div>
  )
}

// ── Browser ────────────────────────────────────────────────────────────────

function BrowserView() {
  const { state, agent, chat } = useBot()
  const browser = state?.browser
  const [url, setUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      setUrl((await agent.stub.getLiveView()) ?? null)
    } finally {
      setLoading(false)
    }
  }, [agent])

  // Use the broadcast URL while fresh; fetch a new one when it goes stale.
  useEffect(() => {
    if (!browser) return
    if (liveViewFresh(browser)) setUrl(browser.liveViewUrl ?? null)
    else if (browser.phase !== "idle" && browser.phase !== "reading") void refresh()
  }, [browser?.liveViewUrl, browser?.liveViewFetchedAt, browser?.phase])

  // Find the paused request_login call so "I'm done" can answer it here too.
  const approvalId = useMemo(() => {
    if (!browser?.toolCallId) return null
    for (const m of chat.messages) {
      for (const p of m.parts as Array<{ toolCallId?: string; state?: string; approval?: { id: string } }>) {
        if (p.toolCallId === browser.toolCallId && p.state === "approval-requested" && p.approval) return p.approval.id
      }
    }
    return null
  }, [chat.messages, browser?.toolCallId])

  if (!browser) return null
  const handoff = needsHuman(browser.phase)

  const done = async (approved: boolean) => {
    await (approved ? agent.stub.finishTakeover() : agent.stub.cancelTakeover()).catch(() => undefined)
    if (approvalId) void chat.addToolApprovalResponse({ id: approvalId, approved, reason: approved ? undefined : "The user cancelled the sign-in." })
  }

  return (
    <div className="flex h-full flex-col">
      {handoff && (
        <div className="flex items-start gap-3 border-b border-warn-line bg-warn-soft px-4 py-3">
          <Hand size={16} className="mt-0.5 shrink-0 text-dot-attention" />
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold">
              {browser.phase === "user_in_control" ? "You have the browser" : `${state?.name ?? "The bot"} needs you to sign in`}
            </div>
            <div className="mt-0.5 text-[12.5px] text-ink-2">
              {browser.instructions ?? "Sign in in the window below, then hand the browser back."} Your password goes straight to the site; the bot never sees it.
            </div>
            <div className="mt-2.5 flex gap-2">
              {browser.phase === "needs_login" && (
                <Button size="sm" onClick={() => void agent.stub.beginTakeover()}>
                  Take control
                </Button>
              )}
              <Button size="sm" variant="primary" onClick={() => void done(true)}>
                I'm done
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void done(false)}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-divider px-3 text-[12px]">
        <span className={cx("size-1.5 rounded-full", handoff ? "bg-dot-attention" : browser.phase === "idle" ? "bg-dot-idle" : "bg-dot-working")} />
        <span className="text-ink-2">{PHASE_LABEL[browser.phase]}</span>
        {browser.pageUrl && <Mono className="min-w-0 flex-1 truncate text-[11.5px] text-muted">{browser.pageUrl}</Mono>}
        {!browser.pageUrl && <span className="flex-1" />}
        <IconButton label="Refresh Live View" onClick={() => void refresh()} disabled={loading}>
          <RefreshCw size={13} className={cx(loading && "animate-spin")} />
        </IconButton>
        {url && (
          <a href={url} target="_blank" rel="noreferrer" className="inline-flex size-7 items-center justify-center rounded-md text-ink-2 hover:bg-hover hover:text-ink" title="Open Live View in a new tab">
            <ExternalLink size={13} />
          </a>
        )}
        <IconButton label="Close browser session" onClick={() => void agent.stub.closeBrowser()}>
          <Power size={13} />
        </IconButton>
      </div>

      <div className="relative min-h-0 flex-1 bg-canvas">
        {url && browser.phase !== "idle" ? (
          <iframe key={url} src={url} title="Live View" className="absolute inset-0 size-full border-0 bg-panel" allow="clipboard-read; clipboard-write" />
        ) : (
          <>
          <Dots />
          <div className="relative h-full">
          <Empty icon={<Globe size={22} strokeWidth={1.5} />} title={browser.phase === "reading" ? "Reading without a browser window" : "No live browser"}>
            {browser.phase === "reading"
              ? `Quick reads use ${browser.engine === "chromium" ? "Chromium" : "Kitesurf"} and finish in seconds.`
              : "When the bot drives Chromium, you watch it here and can take over to sign in."}
          </Empty>
          </div>
          </>
        )}
      </div>
    </div>
  )
}

// ── Workspace ──────────────────────────────────────────────────────────────

function WorkspaceView() {
  const { agent, openPath, state } = useBot()
  const [tree, setTree] = useState<FileNode | null>(null)
  const [selected, setSelected] = useState<string | null>(openPath)
  const [file, setFile] = useState<FileContent | { error: string } | null>(null)

  const load = useCallback(async () => setTree(await agent.stub.getFileTree()), [agent])
  // Reload when the bot changes files.
  const stamp = state?.artifacts[0]?.at
  useEffect(() => {
    void load()
  }, [load, stamp])
  useEffect(() => {
    if (openPath) setSelected(openPath)
  }, [openPath])
  useEffect(() => {
    if (!selected) return setFile(null)
    let alive = true
    void agent.stub.readWorkspaceFile(selected).then((f) => alive && setFile(f))
    return () => {
      alive = false
    }
  }, [selected, agent, stamp])

  return (
    <div className="flex h-full min-h-0">
      <div className="flex w-[38%] min-w-[160px] max-w-[260px] flex-col border-r border-divider">
        <div className="flex h-9 items-center justify-between border-b border-divider pr-1.5 pl-3">
          <Mono className="text-[11.5px] text-muted">/workspace</Mono>
          <IconButton label="Refresh files" onClick={() => void load()}>
            <RefreshCw size={13} />
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-auto py-1">
          {tree?.children?.length ? (
            tree.children.map((n) => <TreeNode key={n.path} node={n} depth={0} selected={selected} onSelect={setSelected} />)
          ) : (
            <div className="px-3 py-2 text-[12px] text-muted">{tree ? "Empty" : "Loading"}</div>
          )}
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <FileViewer file={file} />
      </div>
    </div>
  )
}

function TreeNode({ node, depth, selected, onSelect }: { node: FileNode; depth: number; selected: string | null; onSelect: (p: string) => void }) {
  const [open, setOpen] = useState(depth < 1 || Boolean(selected?.startsWith(node.path + "/")))
  const pad = { paddingLeft: 8 + depth * 12 }
  if (node.kind === "dir") {
    return (
      <div>
        <button style={pad} title={node.path} onClick={() => setOpen(!open)} className="flex w-full items-center gap-1 py-[3px] pr-2 text-left text-[12.5px] text-ink-2 hover:bg-hover">
          {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          <Folder size={13} className="text-muted" />
          <span className="truncate">{node.name}</span>
        </button>
        {open && node.children?.map((c) => <TreeNode key={c.path} node={c} depth={depth + 1} selected={selected} onSelect={onSelect} />)}
      </div>
    )
  }
  const active = selected === node.path
  return (
    <button
      style={{ paddingLeft: 21 + depth * 12 }}
      title={node.path}
      onClick={() => onSelect(node.path)}
      className={cx("flex w-full items-center gap-1.5 py-[3px] pr-2 text-left text-[12.5px]", active ? "bg-hover text-ink" : "text-ink-2 hover:bg-hover")}
    >
      <File size={12.5} className="shrink-0 text-muted" />
      <span className="truncate">{node.name}</span>
    </button>
  )
}

function FileViewer({ file }: { file: FileContent | { error: string } | null }) {
  if (!file) return <Empty icon={<FileCode size={22} strokeWidth={1.5} />} title="Pick a file">Everything the bot writes lives in /workspace.</Empty>
  if ("error" in file) return <Empty title="Can't open this file">{file.error}</Empty>
  return <TextFileViewer file={file} />
}

function TextFileViewer({ file }: { file: FileContent }) {
  const isMarkdown = /\.(md|markdown|mdx)$/i.test(file.path) && !file.binary
  const [mode, setMode] = useState<"preview" | "source">("preview")
  const lines = file.content.split("\n")
  const showPreview = isMarkdown && mode === "preview"
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-divider px-3">
        <Mono className="min-w-0 flex-1 truncate text-[11.5px] text-ink-2">{file.path}</Mono>
        {file.truncated && <span className="text-[11px] text-muted">Preview, first 200 KB</span>}
        {isMarkdown && (
          <Segmented
            size="sm"
            value={mode}
            options={[
              { value: "preview", label: "Preview" },
              { value: "source", label: "Source" },
            ]}
            onChange={setMode}
          />
        )}
      </div>
      {file.binary ? (
        <Empty title="Binary file">No text preview for this file.</Empty>
      ) : showPreview ? (
        <div className="min-h-0 flex-1 overflow-auto px-6 py-5">
          <div className="prose-k mx-auto max-w-[680px] text-[14px]">
            <Markdown>{file.content}</Markdown>
          </div>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto py-2">
          <table className="w-full table-fixed font-mono text-[12px] leading-[1.6]">
            <colgroup>
              <col className="w-12" />
              <col />
            </colgroup>
            <tbody>
              {lines.map((line, i) => (
                <tr key={i}>
                  <td className="pr-3 pl-3 text-right align-top text-muted select-none">{i + 1}</td>
                  <td className="pr-4 whitespace-pre-wrap text-ink [overflow-wrap:anywhere]">{line || " "}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// ── Artifacts ──────────────────────────────────────────────────────────────

const CHANGE_TONE: Record<ArtifactRef["change"], string> = {
  created: "text-dot-working",
  modified: "text-ink-2",
  deleted: "text-danger",
}

function ArtifactsView() {
  const { state, agent, openFile } = useBot()
  const items = state?.artifacts ?? []
  if (!items.length) return <Empty icon={<File size={22} strokeWidth={1.5} />} title="No changes yet">Files the bot creates or edits show up here.</Empty>
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-divider px-3">
        <span className="text-[12px] text-ink-2">{items.length} files changed</span>
        <button className="text-[12px] text-muted hover:text-ink" onClick={() => void agent.stub.clearArtifacts()}>
          Clear
        </button>
      </div>
      <ul className="min-h-0 flex-1 divide-y divide-divider overflow-auto">
        {items.map((a) => (
          <li key={a.path + a.at}>
            <button
              disabled={a.change === "deleted"}
              onClick={() => openFile(a.path)}
              className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-hover disabled:hover:bg-transparent"
            >
              <span className={cx("w-16 shrink-0 text-[11.5px] font-medium", CHANGE_TONE[a.change])}>{a.change}</span>
              <Mono className="min-w-0 flex-1 truncate">{a.path.replace(/^\/workspace\//, "")}</Mono>
              <span className="shrink-0 text-[11.5px] text-muted">{relativeTime(a.at)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

