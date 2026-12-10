/**
 * The bot's browser, on Cloudflare Browser Run:
 *
 * - Quick reads (`web_read`, `web_extract`, `web_links`): stateless Quick
 *   Actions, Kitesurf first because it is fast and cheap, Chromium when
 *   Kitesurf errors or returns an unusable page.
 * - Driving (`browser_execute`): one persistent Chromium session per bot, so
 *   a sign-in done during a takeover is still there afterwards.
 * - Takeover (`request_login`): the bot asks the user to sign in through Live
 *   View. The tool pauses for approval; "I'm done" is the approval.
 *
 * Phase changes go through the pure state machine in `@/shared/takeover`.
 */
import { createBrowserRuntime } from "@cloudflare/think/tools/browser"
import type { BrowserRuntime } from "@cloudflare/think/tools/browser"
import { tool } from "ai"
import type { ToolSet } from "ai"
import { z } from "zod"
import type { TakeoverEvent } from "@/shared/takeover"
import { TAKEOVER_TOOL } from "@/shared/tools"
import { clipToolText } from "./guards"

export type QuickEngine = "kitesurf" | "chromium"

/** Kitesurf output shorter than this counts as a failed render. */
export const MIN_USABLE_CHARS = 200
/** Pages longer than this are saved to /workspace instead of returned whole. */
export const MAX_INLINE_CHARS = 16_000
const PREVIEW_CHARS = 3_000
const MAX_LINKS = 150

/** What the tools need from their host (the BotAgent). */
export interface BrowserHost {
  ctx: DurableObjectState
  browser: BrowserRun
  loader: WorkerLoader
  engine: QuickEngine
  /** Write under /workspace; returns the full path. */
  save(relative: string, content: string): Promise<string>
  /** Feed the takeover state machine. */
  emit(event: TakeoverEvent): void
}

interface Envelope<T> {
  success: boolean
  result: T
  errors?: { message: string; detail?: string }[]
}

export class BrowserRunError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
  }
}

async function parse<T>(res: Response): Promise<T> {
  let body: Partial<Envelope<T>> | undefined
  try {
    body = (await res.json()) as Partial<Envelope<T>>
  } catch {
    throw new BrowserRunError(`Browser Run returned HTTP ${res.status}`, res.status)
  }
  if (!res.ok || !body?.success) {
    const first = body?.errors?.[0]
    throw new BrowserRunError(
      first ? [first.message, first.detail].filter(Boolean).join(": ") : `Browser Run returned HTTP ${res.status}`,
      res.status
    )
  }
  return body.result as T
}

/** A page result Kitesurf may have half-rendered or been blocked on. */
export function usablePage(text: unknown) {
  if (typeof text !== "string") return false
  const trimmed = text.trim()
  if (trimmed.length < MIN_USABLE_CHARS) return false
  return !/(enable javascript|access denied|checking your browser|captcha)/i.test(trimmed.slice(0, 600))
}

/**
 * Run on Kitesurf first (when configured), then Chromium if Kitesurf throws
 * or its result is unusable.
 */
export async function withFallback<T>(
  first: QuickEngine,
  run: (engine: QuickEngine) => Promise<T>,
  usable: (value: T) => boolean
): Promise<{ value: T; engine: QuickEngine }> {
  if (first === "kitesurf") {
    try {
      const value = await run("kitesurf")
      if (usable(value)) return { value, engine: "kitesurf" }
    } catch (err) {
      console.warn("Kitesurf failed, retrying on Chromium:", String(err))
    }
  }
  return { value: await run("chromium"), engine: "chromium" }
}

function engineOption(engine: QuickEngine) {
  return engine === "kitesurf" ? { browser: "kitesurf" } : {}
}

/** `example.com/docs/intro` → `example-com-docs-intro`. */
export function pageSlug(url: string) {
  try {
    const u = new URL(url)
    return `${u.hostname.replace(/^www\./, "")}${u.pathname}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "page"
  } catch {
    return "page"
  }
}

/** Markdown headings with their line numbers, for long saved pages. */
export function outline(markdown: string, max = 60) {
  const out: string[] = []
  markdown.split("\n").forEach((line, i) => {
    if (out.length < max && /^#{1,4}\s/.test(line)) out.push(`${i + 1}: ${line.trim()}`)
  })
  return out
}

const pageInput = {
  url: z.string().url().describe("The page to load"),
  waitForSelector: z
    .string()
    .optional()
    .describe("CSS selector to wait for, when a page builds its content with JavaScript and came back empty"),
}

function pageOptions(input: { url: string; waitForSelector?: string }) {
  return {
    url: input.url,
    gotoOptions: { waitUntil: "networkidle2" as const, timeout: 30_000 },
    ...(input.waitForSelector ? { waitForSelector: { selector: input.waitForSelector, timeout: 15_000 } } : {}),
  }
}

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)
}

/** Stateless quick reads: Kitesurf first, Chromium fallback. */
export function createQuickReadTools(host: BrowserHost): ToolSet {
  const { browser } = host
  const quick = <T,>(action: string, params: Record<string, unknown>, engine: QuickEngine) =>
    browser.quickAction(action as never, { ...params, ...engineOption(engine) } as never).then((r) => parse<T>(r as Response))

  return {
    web_read: tool({
      description:
        "Load a web page and return it as Markdown. Fast and cheap: use this to read articles, docs and most pages. Long pages are saved to /workspace with an outline; read or grep the file instead of fetching again.",
      inputSchema: z.object(pageInput),
      execute: async (input) => {
        host.emit({ type: "quick_read", engine: host.engine, pageUrl: input.url })
        try {
          const { value, engine } = await withFallback(
            host.engine,
            (engine) => quick<string>("markdown", pageOptions(input), engine),
            usablePage
          )
          host.emit({ type: "read_done", engine })
          if (value.length <= MAX_INLINE_CHARS) return { url: input.url, engine, markdown: value }
          const path = await host.save(`downloads/web/${stamp()}-${pageSlug(input.url)}.md`, value)
          return {
            url: input.url,
            engine,
            savedTo: path,
            chars: value.length,
            outline: outline(value),
            preview: value.slice(0, PREVIEW_CHARS),
          }
        } catch (err) {
          host.emit({ type: "read_done", engine: "chromium" })
          return { error: `Could not read ${input.url}: ${String(err instanceof Error ? err.message : err)}` }
        }
      },
    }),

    web_extract: tool({
      description:
        "Extract structured data from a page with AI. Give a plain-language prompt of what to pull out (e.g. 'product name, price and stock'). Returns JSON for you to summarize; never paste it raw to the user.",
      inputSchema: z.object({
        ...pageInput,
        prompt: z.string().min(3).describe("What to extract"),
      }),
      execute: async (input) => {
        host.emit({ type: "quick_read", engine: host.engine, pageUrl: input.url })
        try {
          const { value, engine } = await withFallback(
            host.engine,
            (engine) => quick<unknown>("json", { ...pageOptions(input), prompt: input.prompt }, engine),
            (v) => v !== null && v !== undefined && JSON.stringify(v) !== "{}"
          )
          host.emit({ type: "read_done", engine })
          return { url: input.url, engine, data: JSON.parse(clipToolText(JSON.stringify(value))) as unknown }
        } catch (err) {
          host.emit({ type: "read_done", engine: "chromium" })
          return { error: `Could not extract from ${input.url}: ${String(err instanceof Error ? err.message : err)}` }
        }
      },
    }),

    web_links: tool({
      description: "List the links on a page. Use it to find the right page before reading it.",
      inputSchema: z.object(pageInput),
      execute: async (input) => {
        try {
          // Links come back fine from Chromium only; Kitesurf has no /links.
          const links = await quick<string[]>("links", pageOptions(input), "chromium")
          return { url: input.url, count: links.length, links: links.slice(0, MAX_LINKS) }
        } catch (err) {
          return { error: `Could not list links on ${input.url}: ${String(err instanceof Error ? err.message : err)}` }
        }
      },
    }),
  }
}

/** One persistent Chromium session per bot ("reuse"). */
export function createChromium(host: Pick<BrowserHost, "ctx" | "browser" | "loader">): BrowserRuntime {
  return createBrowserRuntime({
    ctx: host.ctx,
    browser: host.browser as never,
    loader: host.loader,
    session: { mode: "reuse", key: "main" },
    // Quick reads come from createQuickReadTools instead.
    quickActions: false,
  })
}

/** browser_execute (phase → driving) plus the takeover tool. */
export function createDriveTools(host: BrowserHost, chromium: () => BrowserRuntime): ToolSet {
  const tools: ToolSet = {}
  const runtimeTools = chromium().tools
  const execute = runtimeTools.browser_execute
  if (execute?.execute) {
    const run = execute.execute.bind(execute)
    tools.browser_execute = {
      ...execute,
      execute: async (input, options) => {
        host.emit({ type: "drive" })
        return run(input, options)
      },
    }
  }

  tools[TAKEOVER_TOOL] = tool({
    description:
      "Hand your browser to the user so they can sign in, pass MFA, or solve a CAPTCHA. Open the right page with browser_execute first. This pauses until the user says they are done. Never ask for passwords in chat.",
    inputSchema: z.object({
      instructions: z
        .string()
        .min(8)
        .max(200)
        .describe("One sentence for the user, e.g. 'Sign in to GitHub so I can read your private repos.'"),
      url: z.string().url().optional().describe("The page you opened for them"),
    }),
    // The Approval Card is the hand-off: "I'm done" approves it.
    needsApproval: true,
    execute: async () => {
      host.emit({ type: "user_done" })
      return {
        status: "user_finished",
        next: "The user says they are done. Check the page with browser_execute before you continue.",
      }
    },
  })
  return tools
}
