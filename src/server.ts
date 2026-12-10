import { getAgentByName, routeAgentRequest } from "agents"
import { Unauthorized, identify, safeEqual, userIdFor } from "./auth"
import {
  AGENT_NAMES,
  BRIDGE_HEADER,
  DEMO_USER,
  botInstanceName,
} from "./shared/protocol"
import type { BotAgent } from "./agents/bot-agent"
import type { UserHub } from "./agents/user-hub"

// Durable Objects, and the classes the SDK runtimes load by name.
export { BotAgent } from "./agents/bot-agent"
export { UserHub } from "./agents/user-hub"
// The bot's shell (a Dynamic Worker) reaches its workspace through this.
export { WorkspaceServiceProxy } from "@cloudflare/computer"
// Backs `browser_execute`: a durable Code Mode runtime in a DO facet.
export { CodemodeRuntime } from "agents/browser"

/** `/agents/<agent>/<instance>/...` → the agent and instance name. */
function agentTarget(pathname: string) {
  const [, prefix, agent, instance] = pathname.split("/")
  if (prefix !== "agents" || !agent || !instance) return null
  return { agent, instance: decodeURIComponent(instance) }
}

/** A user may reach only their own hub and their own bots. */
function ownsInstance(userId: string, agent: string, instance: string) {
  if (agent === AGENT_NAMES.hub) return instance === userId
  if (agent === AGENT_NAMES.bot) return instance.startsWith(`${userId}:`)
  return false
}

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } })
}

export function hubStub(env: Env, userId: string) {
  return getAgentByName(env.UserHub as unknown as DurableObjectNamespace<UserHub>, userId)
}

export function botStub(env: Env, userId: string, botId: string) {
  return getAgentByName(
    env.BotAgent as unknown as DurableObjectNamespace<BotAgent>,
    botInstanceName(userId, botId)
  )
}

// ── Webhook tokens: `<base64url(userId)>.<secret>` ──────────────────────

export function encodeHookToken(userId: string, secret: string) {
  const b64 = btoa(userId).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
  return `${b64}.${secret}`
}

export function decodeHookToken(token: string) {
  const dot = token.indexOf(".")
  if (dot <= 0) return null
  try {
    const b64 = token.slice(0, dot).replace(/-/g, "+").replace(/_/g, "/")
    const userId = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4))
    if (!/^[\w-]{1,64}$/.test(userId)) return null
    return { userId, secret: token.slice(dot + 1) }
  } catch {
    return null
  }
}

const MAX_HOOK_BYTES = 64 * 1024

async function handleHook(request: Request, env: Env, botId: string, token: string) {
  if (request.method !== "POST") return json({ error: "POST only" }, 405)
  const decoded = decodeHookToken(token)
  if (!decoded || !/^[\w-]{1,64}$/.test(botId)) return json({ error: "Not found" }, 404)
  // Check the bot exists before touching its Durable Object.
  const hub = await hubStub(env, decoded.userId)
  if (!(await hub.hasBot(botId))) return json({ error: "Not found" }, 404)
  const body = await request.text()
  if (body.length > MAX_HOOK_BYTES) return json({ error: "Payload too large" }, 413)
  const bot = await botStub(env, decoded.userId, botId)
  const result = await bot.receiveWebhook({
    secret: decoded.secret,
    body,
    contentType: request.headers.get("content-type") ?? "",
    source: request.headers.get("user-agent") ?? "webhook",
  })
  if (!result.accepted) return json({ error: "Not found" }, 404)
  return json({ ok: true, verdict: result.decision?.verdict, reason: result.decision?.reason })
}

/**
 * The local CLI bridge connects here with `Authorization: Bearer
 * <BRIDGE_SECRET>`. The socket is handed to the user's hub, marked with a
 * header that outside traffic can never carry (it is stripped below).
 */
async function handleBridge(request: Request, env: Env) {
  if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
    return json({ error: "WebSocket upgrade required" }, 426)
  }
  const secret = env.BRIDGE_SECRET?.trim()
  const auth = request.headers.get("authorization") ?? ""
  const presented = auth.startsWith("Bearer ") ? auth.slice(7).trim() : ""
  if (!secret || !presented || !safeEqual(presented, secret)) {
    return new Response("Unauthorized", { status: 401 })
  }
  const who = request.headers.get("x-kestrel-user")?.trim() || DEMO_USER
  const userId = who.includes("@") ? await userIdFor(who.toLowerCase()) : who
  if (!/^[\w-]{1,64}$/.test(userId)) return json({ error: "Bad user" }, 400)
  const url = new URL(request.url)
  url.pathname = `/agents/${AGENT_NAMES.hub}/${encodeURIComponent(userId)}`
  url.search = ""
  const headers = new Headers(request.headers)
  headers.set(BRIDGE_HEADER, "1")
  headers.delete("authorization")
  const forwarded = new Request(url, { method: request.method, headers })
  return (await routeAgentRequest(forwarded, env)) ?? json({ error: "Hub unavailable" }, 503)
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)

    const hook = url.pathname.match(/^\/api\/hooks\/([^/]+)\/([^/]+)\/?$/)
    if (hook) return handleHook(request, env, decodeURIComponent(hook[1]), decodeURIComponent(hook[2]))

    if (url.pathname === "/api/bridge") return handleBridge(request, env)

    let userId: string
    let bypass = false
    try {
      const who = await identify(request, env)
      userId = who.id
      bypass = who.bypass
    } catch (err) {
      if (err instanceof Unauthorized) return new Response("Unauthorized", { status: 401 })
      throw err
    }

    if (url.pathname === "/api/me") return json({ userId, bypass })

    const target = agentTarget(url.pathname)
    if (target) {
      if (!ownsInstance(userId, target.agent, target.instance)) {
        return new Response("Forbidden", { status: 403 })
      }
      // Only /api/bridge may mark a socket as the bridge.
      const headers = new Headers(request.headers)
      headers.delete(BRIDGE_HEADER)
      const clean = new Request(request, { headers })
      const response = await routeAgentRequest(clean, env)
      if (response) return response
      return json({ error: "Unknown agent" }, 404)
    }

    if (url.pathname.startsWith("/api/")) return json({ error: "Not found" }, 404)
    // Everything else is the SPA (assets run first for non-API paths).
    return new Response("Not found", { status: 404 })
  },
} satisfies ExportedHandler<Env>
