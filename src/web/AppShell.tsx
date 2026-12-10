import { HubProvider, useViewer } from "./lib/hub"
import { BotProvider } from "./lib/bot"
import { BotProviderContext } from "./lib/bot-context"
import { Empty } from "./lib/ui"
import { Shell } from "./components/Shell"

/** `/app`: the live workbench, backed by the user's Durable Objects. */
export default function AppShell() {
  const { viewer, error } = useViewer()
  if (error) return <Empty title="Can't open Kestrel">{error}</Empty>
  if (!viewer) return <Empty title="Loading" />
  return (
    <HubProvider viewer={viewer}>
      <BotProviderContext.Provider value={BotProvider}>
        <Shell />
      </BotProviderContext.Provider>
    </HubProvider>
  )
}
