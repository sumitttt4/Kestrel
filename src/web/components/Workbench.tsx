import { useEffect } from "react"
import { Bot } from "lucide-react"
import { Group, Panel, Separator } from "react-resizable-panels"
import { useHub } from "../lib/hub-context"
import { useBotProvider } from "../lib/bot-context"
import { navigate, useBase } from "../lib/router"
import { Empty } from "../lib/ui"
import { Dots } from "../lib/shaders"
import { ActionStream } from "./ActionStream"
import { BotRail } from "./BotRail"
import { LiveCanvas } from "./LiveCanvas"

function Handle() {
  return <Separator className="w-px bg-line transition-colors duration-150 hover:bg-line-strong data-[separator=active]:bg-ink" />
}

/** The 3-pane workbench: roster, conversation, live canvas. */
export function Workbench({ botId }: { botId?: string }) {
  const { state, live } = useHub()
  const base = useBase()
  const BotProvider = useBotProvider()
  const exists = botId ? state.bots.some((b) => b.id === botId) : false

  // With no bot picked, open the first one.
  useEffect(() => {
    if (!live) return
    if ((!botId || !exists) && state.bots[0]) navigate(`${base}/bots/${encodeURIComponent(state.bots[0].id)}`, { replace: true })
  }, [live, botId, exists, state.bots, base])

  const panes = (
    <Group orientation="horizontal" className="h-full">
      <Panel id="rail" defaultSize="20%" minSize="200px" maxSize="30%">
        <BotRail activeId={botId} />
      </Panel>
      <Handle />
      <Panel id="stream" defaultSize="42%" minSize="25%">
        {botId && exists ? (
          <ActionStream />
        ) : (
          <div className="relative h-full bg-panel">
            <Dots />
            <Empty icon={<Bot size={24} strokeWidth={1.5} />} title={live ? "Hire your first bot" : "Connecting"}>
              {live ? "Give it a name and a job in the left rail. It gets its own workspace, browser and rules." : "Opening your workspace."}
            </Empty>
          </div>
        )}
      </Panel>
      <Handle />
      <Panel id="canvas" defaultSize="38%" minSize="22%">
        {botId && exists ? (
          <LiveCanvas />
        ) : (
          <div className="h-full bg-panel" />
        )}
      </Panel>
    </Group>
  )
  // One socket per open bot, shared by the stream and the canvas.
  return botId && exists ? (
    <BotProvider key={botId} botId={botId}>
      {panes}
    </BotProvider>
  ) : (
    panes
  )
}
