import { useEffect, useMemo, useRef, useState } from "react"
import type { ReactNode } from "react"
import { useAgent } from "agents/react"
import { AGENT_NAMES, OFFLINE_BRIDGE, isHubEvent } from "@/shared/protocol"
import type { HubEvent, HubState } from "@/shared/protocol"
import type { UserHub } from "@/agents/user-hub"
import { HubContext } from "./hub-context"
import type { HubContextValue, Viewer } from "./hub-context"

const EMPTY_HUB: HubState = { bots: [], board: [], skills: [], bridge: OFFLINE_BRIDGE }

/** Who is signed in. `/api/me` answers from Access, or "demo" in dev bypass. */
export function useViewer() {
  const [viewer, setViewer] = useState<Viewer | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    fetch("/api/me", { headers: { accept: "application/json" } })
      .then(async (r) => {
        if (!r.ok) throw new Error(r.status === 401 ? "Sign in through Cloudflare Access to continue." : `HTTP ${r.status}`)
        return (await r.json()) as Viewer
      })
      .then((v) => alive && setViewer(v))
      .catch((e: unknown) => alive && setError(String(e instanceof Error ? e.message : e)))
    return () => {
      alive = false
    }
  }, [])
  return { viewer, error }
}

const MAX_LOG_CHARS = 40_000

export function HubProvider({ viewer, children }: { viewer: Viewer; children: ReactNode }) {
  const [bridgeLog, setBridgeLog] = useState<HubContextValue["bridgeLog"]>({})
  const logRef = useRef(bridgeLog)
  logRef.current = bridgeLog
  const agent = useAgent<UserHub, HubState>({
    agent: AGENT_NAMES.hub,
    name: viewer.userId,
    onMessage: (event: MessageEvent) => {
      if (typeof event.data !== "string" || !event.data.startsWith('{"type":"kestrel:')) return
      let parsed: unknown
      try {
        parsed = JSON.parse(event.data)
      } catch {
        return
      }
      if (!isHubEvent(parsed)) return
      const e = parsed as HubEvent
      setBridgeLog((prev) => {
        const current = prev[e.botId]
        if (e.type === "kestrel:bridge_chunk") {
          const base = current && current.jobId === e.jobId ? current.text : ""
          const text = (base + e.data).slice(-MAX_LOG_CHARS)
          return { ...prev, [e.botId]: { jobId: e.jobId, text, done: false } }
        }
        if (!current || current.jobId !== e.jobId) return prev
        return { ...prev, [e.botId]: { ...current, done: true, exitCode: e.exitCode } }
      })
    },
  })
  const value = useMemo<HubContextValue>(
    () => ({ viewer, state: agent.state ?? EMPTY_HUB, live: agent.state !== undefined, agent, bridgeLog }),
    [viewer, agent, agent.state, bridgeLog]
  )
  return <HubContext.Provider value={value}>{children}</HubContext.Provider>
}
