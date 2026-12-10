import { createContext, useContext, useMemo, useState } from "react"
import type { ReactNode } from "react"
import { useAgent } from "agents/react"
import { useAgentChat } from "@cloudflare/think/react"
import { AGENT_NAMES, botInstanceName } from "@/shared/protocol"
import type { BotState } from "@/shared/protocol"
import type { BotAgent } from "@/agents/bot-agent"
import { useHub } from "./hub"

export type CanvasTab = "browser" | "workspace" | "artifacts"

type BotAgentSocket = ReturnType<typeof useAgent<BotAgent, BotState>>
type Chat = ReturnType<typeof useAgentChat>

interface BotContextValue {
  botId: string
  state: BotState | undefined
  agent: BotAgentSocket
  chat: Chat
  busy: boolean
  canvasTab: CanvasTab
  setCanvasTab: (tab: CanvasTab) => void
  /** A file the user asked to open in the Workspace viewer. */
  openPath: string | null
  openFile: (path: string) => void
}

const BotContext = createContext<BotContextValue | null>(null)

/** One WebSocket per open bot: live state plus the chat transcript. */
export function BotProvider({ botId, children }: { botId: string; children: ReactNode }) {
  const { viewer } = useHub()
  const agent = useAgent<BotAgent, BotState>({
    agent: AGENT_NAMES.bot,
    name: botInstanceName(viewer.userId, botId),
  })
  const chat = useAgentChat({ agent })
  const [canvasTab, setCanvasTab] = useState<CanvasTab>("workspace")
  const [openPath, setOpenPath] = useState<string | null>(null)
  const busy = chat.status === "submitted" || chat.status === "streaming"

  const value = useMemo<BotContextValue>(
    () => ({
      botId,
      state: agent.state,
      agent,
      chat,
      busy,
      canvasTab,
      setCanvasTab,
      openPath,
      openFile: (path: string) => {
        setOpenPath(path)
        setCanvasTab("workspace")
      },
    }),
    [botId, agent, agent.state, chat, busy, canvasTab, openPath]
  )
  return <BotContext.Provider value={value}>{children}</BotContext.Provider>
}

export function useBot() {
  const value = useContext(BotContext)
  if (!value) throw new Error("useBot outside BotProvider")
  return value
}
