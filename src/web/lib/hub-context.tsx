import { createContext, useContext } from "react"
import type { useAgent } from "agents/react"
import type { HubState } from "@/shared/protocol"
import type { UserHub } from "@/agents/user-hub"

/**
 * What every screen reads about the signed-in user's hub. The live app fills
 * it from the UserHub WebSocket (`./hub.tsx`); the public demo fills it from
 * an in-memory store (`../demo`). Screens import only this file, so the demo
 * never loads the WebSocket client.
 */
export interface Viewer {
  userId: string
  bypass: boolean
}

type HubAgent = ReturnType<typeof useAgent<UserHub, HubState>>

/** The hub's RPC methods (`agent.stub.*`). */
export type HubStub = HubAgent["stub"]

export interface BridgeLogEntry {
  jobId: string
  text: string
  done: boolean
  exitCode?: number | null
}

export interface HubContextValue {
  viewer: Viewer
  state: HubState
  live: boolean
  agent: { stub: HubStub }
  /** Recent local CLI output per bot, newest last. */
  bridgeLog: Record<string, BridgeLogEntry>
}

export const HubContext = createContext<HubContextValue | null>(null)

export function useHub() {
  const value = useContext(HubContext)
  if (!value) throw new Error("useHub outside HubProvider")
  return value
}
