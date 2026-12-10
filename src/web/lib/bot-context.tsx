import { createContext, useContext, useMemo, useState } from "react"
import type { ComponentType, ReactNode } from "react"
import type { useAgent } from "agents/react"
import type { useAgentChat } from "@cloudflare/think/react"
import type { BotState } from "@/shared/protocol"
import type { BotAgent } from "@/agents/bot-agent"

/**
 * What the stream and the canvas read about the open bot. Filled by the live
 * BotAgent WebSocket (`./bot.tsx`) or by the in-memory demo (`../demo`).
 */
export type CanvasTab = "browser" | "workspace" | "artifacts"

type BotAgentSocket = ReturnType<typeof useAgent<BotAgent, BotState>>
type Chat = ReturnType<typeof useAgentChat>

/** The bot's RPC methods (`agent.stub.*`). */
export type BotStub = BotAgentSocket["stub"]

/** The parts of the chat hook the screens use. */
export type BotChat = Pick<Chat, "messages" | "error" | "status" | "sendMessage" | "addToolApprovalResponse" | "stop">

export interface CanvasState {
  canvasTab: CanvasTab
  setCanvasTab: (tab: CanvasTab) => void
  /** A file the user asked to open in the Workspace viewer. */
  openPath: string | null
  openFile: (path: string) => void
}

export interface BotContextValue extends CanvasState {
  botId: string
  state: BotState | undefined
  agent: { stub: BotStub }
  chat: BotChat
  busy: boolean
}

export const BotContext = createContext<BotContextValue | null>(null)

export function useBot() {
  const value = useContext(BotContext)
  if (!value) throw new Error("useBot outside BotProvider")
  return value
}

/** Which tab the canvas shows and which file is open; shared by both providers. */
export function useCanvasState(initial: CanvasTab = "workspace"): CanvasState {
  const [canvasTab, setCanvasTab] = useState<CanvasTab>(initial)
  const [openPath, setOpenPath] = useState<string | null>(null)
  return useMemo(
    () => ({
      canvasTab,
      setCanvasTab,
      openPath,
      openFile: (path: string) => {
        setOpenPath(path)
        setCanvasTab("workspace")
      },
    }),
    [canvasTab, openPath]
  )
}

export type BotProviderComponent = ComponentType<{ botId: string; children: ReactNode }>

/** The provider the Workbench wraps around an open bot: live or demo. */
export const BotProviderContext = createContext<BotProviderComponent | null>(null)

export function useBotProvider() {
  const value = useContext(BotProviderContext)
  if (!value) throw new Error("No BotProvider registered")
  return value
}
