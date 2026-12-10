import { createAI } from "agents/models/ai-sdk"
import type { CloudflareLanguageModelId } from "agents/models/ai-sdk"
import { generateText } from "ai"
import type { GatekeeperDecision } from "@/shared/protocol"

/**
 * Model plumbing. Every call goes through Cloudflare AI Gateway on the `AI`
 * binding:
 *
 * - MODEL: the chat model for turns the user is watching.
 * - BACKGROUND_MODEL: cheap model for routines and the webhook gatekeeper.
 * - FALLBACK_MODEL: a Workers AI model a third-party model falls back to.
 *
 * Plus the router that sends heavy coding/research turns to the user's local
 * CLI (through the bridge) when they prefer it and it is online.
 */

/** The bindings model code reads. Model ids are plain strings so a deployment can change them. */
export interface ModelEnv {
  AI: Ai
  AI_GATEWAY_ID: string
  MODEL: string
  BACKGROUND_MODEL: string
  FALLBACK_MODEL: string
}

export function gatewayId(env: ModelEnv) {
  return env.AI_GATEWAY_ID?.trim() || "default"
}

/** "@cf/..." is Workers AI; anything else is a third-party catalog id. */
export function isWorkersAI(modelId: string) {
  return modelId.startsWith("@cf/")
}

/** The model id for a turn. Background turns prefer BACKGROUND_MODEL. */
export function pickModelId(env: ModelEnv, background: boolean) {
  const chat = env.MODEL.trim()
  if (!background) return chat
  return env.BACKGROUND_MODEL?.trim() || chat
}

/**
 * The fallback chain for a model: a third-party model retries on the Workers
 * AI FALLBACK_MODEL, so a missing key or provider outage degrades the answer
 * instead of breaking the bot. Workers AI models have no fallback.
 */
export function fallbackFor(env: ModelEnv, modelId: string): string[] {
  const safety = env.FALLBACK_MODEL?.trim() ?? ""
  if (!safety || isWorkersAI(modelId) || !isWorkersAI(safety) || safety === modelId) return []
  return [safety]
}

/** An AI SDK model through AI Gateway, tagged for per-bot analytics. */
export function languageModel(
  env: ModelEnv,
  modelId: string,
  metadata: Record<string, string> = {}
) {
  const ai = createAI({ binding: env.AI, gateway: gatewayId(env) })
  const fallback = fallbackFor(env, modelId)
  return ai(modelId as CloudflareLanguageModelId, {
    ...(fallback.length ? { fallback: fallback as CloudflareLanguageModelId[] } : {}),
    metadata,
  })
}

// ── Gatekeeper: IGNORE or WAKE, with a one-line reason ──────────────────

export const GATEKEEPER_SYSTEM = `You are the gatekeeper for an AI teammate. Decide whether the event below needs the teammate to wake up and work.

Answer with exactly one line, in this form:
WAKE: <one short reason>
or
IGNORE: <one short reason>

WAKE only when the event clearly relates to the teammate's job and needs action now. IGNORE noise, duplicates, pings, bots talking to bots, and anything outside the job. When unsure, IGNORE.`

/** Parse the gatekeeper's reply. Anything unclear is IGNORE (fail closed). */
export function parseGatekeeper(text: string, now = Date.now()): GatekeeperDecision {
  const line =
    text
      .split("\n")
      .map((l) => l.trim().replace(/^[*_`#>\s-]+/, ""))
      .find((l) => /^(WAKE|IGNORE)\b/i.test(l)) ?? ""
  const match = line.match(/^(WAKE|IGNORE)\b\s*[:\-–—]?\s*(.*)$/i)
  if (!match) {
    return { verdict: "IGNORE", reason: "The gatekeeper gave no clear answer.", at: now }
  }
  const verdict = match[1].toUpperCase() as "WAKE" | "IGNORE"
  const reason = (match[2] || (verdict === "WAKE" ? "Needs attention." : "Not relevant.")).slice(0, 200)
  return { verdict, reason, at: now }
}

export interface GatekeeperInput {
  botName: string
  role: string
  kind: "webhook" | "routine"
  /** The routine's task, or the webhook's source. */
  subject: string
  /** The event body (already trimmed). */
  payload: string
}

const MAX_GATEKEEPER_PAYLOAD = 6_000

export function gatekeeperPrompt(input: GatekeeperInput) {
  const payload =
    input.payload.length > MAX_GATEKEEPER_PAYLOAD
      ? `${input.payload.slice(0, MAX_GATEKEEPER_PAYLOAD)}\n[...cut]`
      : input.payload
  return `Teammate: ${input.botName}
Job: ${input.role || "General assistant"}
Event kind: ${input.kind}
${input.kind === "routine" ? "Routine task" : "Source"}: ${input.subject}

Event:
${payload || "(empty)"}`
}

/** Ask BACKGROUND_MODEL whether an event should wake the bot. */
export async function runGatekeeper(
  env: ModelEnv,
  input: GatekeeperInput,
  metadata: Record<string, string> = {}
): Promise<GatekeeperDecision> {
  try {
    const { text } = await generateText({
      model: languageModel(env, pickModelId(env, true), { ...metadata, turn: "gatekeeper" }),
      system: GATEKEEPER_SYSTEM,
      prompt: gatekeeperPrompt(input),
      maxOutputTokens: 80,
      temperature: 0,
    })
    return parseGatekeeper(text)
  } catch (err) {
    return {
      verdict: "IGNORE",
      reason: `Gatekeeper unavailable: ${String(err).slice(0, 120)}`,
      at: Date.now(),
    }
  }
}

// ── Local bridge router ─────────────────────────────────────────────────

const HEAVY_WORK =
  /\b(refactor|implement|debug|fix (the|this|a) bug|write (a |the )?(test|script|function|module|class)|code review|review (my|this|the) (code|pr|diff)|stack ?trace|compile|typescript|python|rust|golang|repo(sitory)?|pull request|unit tests?|research|deep dive|investigate|benchmark|migrat(e|ion))\b/i

export interface RouteInput {
  preferLocal: boolean
  bridgeOnline: boolean
  cliAvailable: boolean
  background: boolean
  text: string
}

export type TurnRoute = { kind: "cloud" } | { kind: "local"; reason: string }

/**
 * `prefer_local_bridge`: heavy coding or research turns go to the local CLI
 * when the user prefers it and the bridge is online with that CLI. Everything
 * else (and every turn while the bridge is offline) stays on the cloud model,
 * which is also the fallback when a local run fails.
 */
export function routeTurn(input: RouteInput): TurnRoute {
  if (!input.preferLocal || input.background) return { kind: "cloud" }
  if (!input.bridgeOnline || !input.cliAvailable) return { kind: "cloud" }
  const text = input.text.trim()
  if (!text) return { kind: "cloud" }
  if (HEAVY_WORK.test(text)) return { kind: "local", reason: "Coding or research work" }
  if (text.length > 1_200) return { kind: "local", reason: "Long, involved request" }
  if (/```/.test(text)) return { kind: "local", reason: "Includes code" }
  return { kind: "cloud" }
}
