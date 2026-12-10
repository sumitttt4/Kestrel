import { useState } from "react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { FileText, Lock, Search, Trash2 } from "lucide-react"
import type { InstalledSkill, SkillPreview } from "@/shared/protocol"
import { useHub } from "../lib/hub"
import { relativeTime, shortSha } from "../lib/format"
import { Button, Chip, Drawer, IconButton, Mono, SectionLabel, Segmented, TextInput, cx } from "../lib/ui"

/**
 * Inspect a skill source, see exactly what will be pinned (commit, files,
 * SKILL.md), then pin it to one bot or all of them. Nothing here runs code.
 */
export function SkillDrawer({ open, onClose, botId }: { open: boolean; onClose: () => void; botId?: string }) {
  const { state, agent } = useHub()
  const [source, setSource] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [candidates, setCandidates] = useState<string[]>([])
  const [preview, setPreview] = useState<SkillPreview | null>(null)
  const [view, setView] = useState<"installed" | "add">(state.skills.length ? "installed" : "add")
  const botName = state.bots.find((b) => b.id === botId)?.name

  const inspect = async (pick?: string) => {
    if (!source.trim()) return
    setBusy(true)
    setError(null)
    setPreview(null)
    try {
      const res = await agent.stub.inspectSkill({ source, pick })
      if ("preview" in res) {
        setPreview(res.preview)
        setCandidates([])
      } else {
        setError(res.error)
        setCandidates(res.candidates)
      }
    } finally {
      setBusy(false)
    }
  }

  const pin = async (scope: "all" | string[]) => {
    if (!preview) return
    setBusy(true)
    setError(null)
    try {
      await agent.stub.installSkill({ source: preview.source, commit: preview.commit, path: preview.path, digest: preview.digest, scope })
      setPreview(null)
      setSource("")
      setView("installed")
    } catch (err) {
      setError(String(err instanceof Error ? err.message : err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer open={open} onClose={onClose} width={560} title="Skills" subtitle="Read-only instructions, pinned to an exact commit. Kestrel never runs skill scripts.">
      <div className="border-b border-divider px-5 py-3">
        <Segmented
          size="sm"
          value={view}
          options={[
            { value: "installed", label: `Pinned (${state.skills.length})` },
            { value: "add", label: "Add a skill" },
          ]}
          onChange={setView}
        />
      </div>

      {view === "installed" ? (
        <Installed skills={state.skills} />
      ) : (
        <div className="px-5 py-5">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void inspect()
            }}
            className="flex gap-2"
          >
            <TextInput
              mono
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="owner/repo, a GitHub URL, npx skills add …, or https://site"
              aria-label="Skill source"
            />
            <Button type="submit" variant="primary" disabled={busy || !source.trim()}>
              <Search size={13} /> Inspect
            </Button>
          </form>
          <div className="mt-2 text-[12px] text-muted">
            Also reads <Mono className="text-[11px]">/.well-known/agent-skills/index.json</Mono> on any https site.
          </div>

          {error && <div className="mt-4 rounded-md border border-danger-line bg-danger-soft px-3 py-2 text-[12.5px] text-danger">{error}</div>}
          {candidates.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {candidates.map((c, i) => (
                <button key={c + i} onClick={() => void inspect(c)} className="rounded-full border border-line px-2.5 py-1 font-mono text-[11.5px] hover:bg-hover">
                  {c}
                </button>
              ))}
            </div>
          )}

          {preview && (
            <div className="mt-5 overflow-hidden rounded-xl border border-line">
              <div className="border-b border-divider px-4 py-3">
                <div className="text-[15px] font-semibold tracking-[-0.01em]">{preview.name}</div>
                {preview.description && <div className="mt-0.5 text-[12.5px] text-ink-2">{preview.description}</div>}
                <dl className="mt-3 grid grid-cols-[72px_1fr] gap-y-1 text-[12px]">
                  <dt className="text-muted">Source</dt>
                  <dd><Mono className="text-[11.5px]">{preview.source}{preview.path ? `/${preview.path}` : ""}</Mono></dd>
                  <dt className="text-muted">Pinned to</dt>
                  <dd>
                    {preview.commit ? (
                      <Mono className="text-[11.5px]" >
                        <span title={preview.commit}>{shortSha(preview.commit)}</span>
                      </Mono>
                    ) : (
                      <span className="text-ink-2">content digest <Mono className="text-[11.5px]">{preview.digest.slice(0, 12)}</Mono> (sites have no commits)</span>
                    )}
                  </dd>
                </dl>
              </div>
              <div className="border-b border-divider px-4 py-3">
                <SectionLabel>Files</SectionLabel>
                <ul className="mt-2 max-h-36 space-y-0.5 overflow-auto">
                  {preview.files.map((f) => {
                    const skipped = preview.skipped.includes(f.path)
                    return (
                      <li key={f.path} className="flex items-center gap-2 text-[12px]">
                        {skipped ? <Lock size={11} className="text-muted" /> : <FileText size={11} className="text-muted" />}
                        <Mono className={cx("min-w-0 flex-1 truncate text-[11.5px]", skipped && "text-muted")}>{f.path}</Mono>
                        {skipped && <span className="text-[11px] text-muted">never run</span>}
                      </li>
                    )
                  })}
                </ul>
              </div>
              <div className="max-h-[340px] overflow-auto px-4 py-3">
                <SectionLabel className="mb-2">SKILL.md</SectionLabel>
                <div className="prose-k text-[13px]">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{preview.skillMd || "_Empty_"}</ReactMarkdown>
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-divider bg-canvas px-4 py-3">
                {botId && (
                  <Button disabled={busy} onClick={() => void pin([botId])}>
                    Pin to {botName ?? "This Bot"}
                  </Button>
                )}
                <Button variant="primary" disabled={busy} onClick={() => void pin("all")}>
                  Pin to All Bots
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Drawer>
  )
}

function Installed({ skills }: { skills: InstalledSkill[] }) {
  const { state, agent } = useHub()
  const [openId, setOpenId] = useState<string | null>(null)
  if (!skills.length) return <div className="px-5 py-10 text-center text-[13px] text-ink-2">No skills pinned yet.</div>

  return (
    <ul className="divide-y divide-divider">
      {skills.map((s) => {
        const expanded = openId === s.id
        const scopeIds = s.scope === "all" ? [] : s.scope
        return (
          <li key={s.id} className="px-5 py-4">
            <div className="flex items-start gap-3">
              <button className="min-w-0 flex-1 text-left" onClick={() => setOpenId(expanded ? null : s.id)}>
                <div className="text-[13.5px] font-semibold">{s.name}</div>
                {s.description && <div className="mt-0.5 line-clamp-2 text-[12.5px] text-ink-2">{s.description}</div>}
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted">
                  <Mono className="text-[11px]">{s.source}</Mono>
                  <span>@</span>
                  <Mono className="text-[11px]">{s.commit ? shortSha(s.commit) : s.digest.slice(0, 7)}</Mono>
                  <span>· pinned {relativeTime(s.installedAt)}</span>
                </div>
              </button>
              <IconButton label="Remove skill" onClick={() => void agent.stub.removeSkill(s.id)}>
                <Trash2 size={14} />
              </IconButton>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <ScopeChip active={s.scope === "all"} onClick={() => void agent.stub.setSkillScope(s.id, s.scope === "all" ? [] : "all")}>
                All bots
              </ScopeChip>
              {s.scope !== "all" &&
                state.bots.map((b) => {
                  const on = scopeIds.includes(b.id)
                  return (
                    <ScopeChip
                      key={b.id}
                      active={on}
                      onClick={() => void agent.stub.setSkillScope(s.id, on ? scopeIds.filter((id) => id !== b.id) : [...scopeIds, b.id])}
                    >
                      {b.name}
                    </ScopeChip>
                  )
                })}
              {s.scope !== "all" && scopeIds.length === 0 && <Chip>Not pinned to any bot</Chip>}
            </div>
            {expanded && (
              <div className="prose-k mt-3 max-h-[320px] overflow-auto rounded-lg border border-line px-3 py-2 text-[13px]">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{s.skillMd || "_Empty_"}</ReactMarkdown>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function ScopeChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cx(
        "rounded-full border px-2.5 py-0.5 text-[12px] font-medium transition-colors duration-150",
        active ? "border-ink bg-ink text-canvas" : "border-line text-ink-2 hover:text-ink"
      )}
    >
      {children}
    </button>
  )
}
