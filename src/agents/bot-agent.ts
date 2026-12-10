import { Think } from "@cloudflare/think"
import { DEFAULT_MAX_STEPS, DEFAULT_RULES, IDLE_BROWSER } from "@/shared/protocol"
import type { BotState, GatekeeperDecision } from "@/shared/protocol"

/** One per bot (`<userId>:<botId>`). */
export class BotAgent extends Think<Env, BotState> {
  initialState: BotState = {
    id: "",
    name: "New bot",
    role: "",
    status: "idle",
    rules: DEFAULT_RULES,
    routines: [],
    maxSteps: DEFAULT_MAX_STEPS,
    browser: IDLE_BROWSER,
    bridge: { preferLocal: false, cli: "claude" },
    artifacts: [],
    webhook: { enabled: false },
  }

  override getModel() {
    return this.env.MODEL as string
  }

  /** DO RPC from the Worker's webhook route. */
  async receiveWebhook(_event: {
    secret: string
    body: string
    contentType: string
    source: string
  }): Promise<{ accepted: boolean; decision?: GatekeeperDecision }> {
    return { accepted: false }
  }
}
