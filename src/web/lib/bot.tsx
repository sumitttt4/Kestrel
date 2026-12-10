import { useMemo } from "react"
import type { ReactNode } from "react"
import { useAgent } from "agents/react"
import { useAgentChat } from "@cloudflare/think/react"
import { AGENT_NAMES, botInstanceName } from "@/shared/protocol"
import type { BotState } from "@/shared/protocol"
import type { BotAgent } from "@/agents/bot-agent"
import { useHub } from "./hub-context"
import { BotContext, useCanvasState } from "./bot-context"
import type { BotContextValue } from "./bot-context"

/** One WebSocket per open bot: live state plus the chat transcript. */
export function BotProvider({ botId, children }: { botId: string; children: ReactNode }) {
  const { viewer } = useHub()
  const agent = useAgent<BotAgent, BotState>({
    agent: AGENT_NAMES.bot,
    name: botInstanceName(viewer.userId, botId),
  })
  const chat = useAgentChat({ agent })
  const canvas = useCanvasState()
  const busy = chat.status === "submitted" || chat.status === "streaming"

  const value = useMemo<BotContextValue>(
    () => ({ botId, state: agent.state, agent, chat, busy, ...canvas }),
    [botId, agent, agent.state, chat, busy, canvas]
  )
  return <BotContext.Provider value={value}>{children}</BotContext.Provider>
}
