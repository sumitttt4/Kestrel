import { Agent } from "agents"
import { OFFLINE_BRIDGE } from "@/shared/protocol"
import type { HubState } from "@/shared/protocol"

/** One per user: bot roster, Mission Board, installed skills, bridge state. */
export class UserHub extends Agent<Env, HubState> {
  initialState: HubState = { bots: [], board: [], skills: [], bridge: OFFLINE_BRIDGE }

  /** DO RPC: whether this user has a bot with this id. */
  async hasBot(botId: string) {
    return this.state.bots.some((b) => b.id === botId)
  }
}
