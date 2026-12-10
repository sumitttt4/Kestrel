#!/usr/bin/env node
/**
 * Kestrel local bridge.
 *
 * Opens one outbound, authenticated WebSocket to your Kestrel Worker and
 * runs tasks on the AI CLIs you are already signed in to (claude, codex,
 * gemini). Each run gets a fresh temp folder that is deleted afterwards.
 * Output streams back live. Nothing listens on a local port.
 *
 *   KESTREL_URL=https://kestrel.you.workers.dev \
 *   KESTREL_USER=you@example.com \
 *   BRIDGE_SECRET=... \
 *   pnpm bridge
 *
 * Spawning is Windows-safe: cross-spawn resolves `.cmd` shims via PATHEXT,
 * windowsHide keeps consoles from flashing, and prompts go over stdin so
 * no shell quoting is ever involved.
 */
import { mkdtemp, rm } from "node:fs/promises"
import { existsSync, statSync } from "node:fs"
import { hostname, platform, tmpdir } from "node:os"
import { delimiter, join } from "node:path"
import type { ChildProcess } from "node:child_process"
import spawn from "cross-spawn"
import WebSocket from "ws"

const VERSION = "0.1.0"
const PROTOCOL = 1
const CLIS = ["claude", "codex", "gemini"] as const
type Cli = (typeof CLIS)[number]

const MAX_JOBS = 2
const MAX_OUTPUT = 200_000
const FLUSH_MS = 100
const HEARTBEAT_MS = 30_000
const KILL_GRACE_MS = 3_000

/** How each CLI runs one non-interactive task, prompt on stdin. */
const COMMANDS: Record<Cli, string[]> = {
  claude: ["-p", "--output-format", "text"],
  codex: ["exec", "--skip-git-repo-check", "-"],
  gemini: [],
}

/** Keys that would bill an API account instead of your CLI subscription. */
const FOREIGN_KEYS = ["ANTHROPIC_API_KEY", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "BRIDGE_SECRET"]

// ── Config ─────────────────────────────────────────────────────────────────

function required(name: string) {
  const value = process.env[name]?.trim()
  if (!value) {
    console.error(`Missing ${name}. Set KESTREL_URL, KESTREL_USER and BRIDGE_SECRET. See the README.`)
    process.exit(1)
  }
  return value
}

const BASE = required("KESTREL_URL").replace(/\/+$/, "")
const USER = process.env.KESTREL_USER?.trim() || "demo"
const SECRET = required("BRIDGE_SECRET")
const KEEP_KEYS = process.env.KESTREL_KEEP_API_KEYS === "1"

function bridgeUrl() {
  const url = new URL("/api/bridge", BASE)
  if (url.protocol === "https:") url.protocol = "wss:"
  else if (url.protocol === "http:") url.protocol = "ws:"
  else throw new Error(`KESTREL_URL must be http(s), got ${BASE}`)
  if (url.protocol === "ws:" && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname)) {
    throw new Error("Use https for anything but localhost: the secret travels in a header.")
  }
  return url.href
}

// ── CLI discovery (PATH + PATHEXT, no shell) ────────────────────────────────

function findOnPath(name: string): string | null {
  const exts = platform() === "win32" ? (process.env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD").split(";").filter(Boolean) : [""]
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    if (!dir) continue
    for (const ext of exts) {
      const candidate = join(dir, name + ext.toLowerCase())
      const upper = join(dir, name + ext)
      for (const p of new Set([candidate, upper])) {
        try {
          if (existsSync(p) && statSync(p).isFile()) return p
        } catch {
          /* unreadable entry */
        }
      }
    }
  }
  return null
}

function detectClis(): Cli[] {
  return CLIS.filter((c) => findOnPath(c) !== null)
}

function childEnv() {
  const env: NodeJS.ProcessEnv = { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0", CI: "1" }
  if (!KEEP_KEYS) for (const k of FOREIGN_KEYS) delete env[k]
  else delete env.BRIDGE_SECRET
  return env
}

// ── Jobs ───────────────────────────────────────────────────────────────────

interface Job {
  child: ChildProcess
  dir: string
  timer: NodeJS.Timeout
  cancelled: boolean
}

const jobs = new Map<string, Job>()

type Up =
  | { type: "hello"; protocol: number; version: string; host: string; platform: string; clis: Cli[] }
  | { type: "chunk"; jobId: string; stream: "stdout" | "stderr"; data: string }
  | { type: "done"; jobId: string; exitCode: number | null; output: string }
  | { type: "error"; jobId: string; message: string }
  | { type: "pong"; at: number }

type Down =
  | { type: "run"; jobId: string; cli: Cli; prompt: string; timeoutMs: number }
  | { type: "cancel"; jobId: string }
  | { type: "ping"; at: number }
  | { type: "welcome"; userId: string }

let socket: WebSocket | null = null

function send(msg: Up) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(msg))
}

function stop(child: ChildProcess) {
  if (child.exitCode !== null || child.killed) return
  child.kill()
  setTimeout(() => child.exitCode === null && child.kill("SIGKILL"), KILL_GRACE_MS).unref()
}

async function run(msg: Extract<Down, { type: "run" }>) {
  const { jobId, cli, prompt } = msg
  if (!CLIS.includes(cli)) return send({ type: "error", jobId, message: `Unknown CLI ${String(cli)}.` })
  if (jobs.size >= MAX_JOBS) return send({ type: "error", jobId, message: "The bridge is busy. Try again shortly." })
  if (!findOnPath(cli)) return send({ type: "error", jobId, message: `${cli} is not installed on this machine.` })

  const dir = await mkdtemp(join(tmpdir(), "kestrel-"))
  const child = spawn(cli, COMMANDS[cli], { cwd: dir, env: childEnv(), stdio: ["pipe", "pipe", "pipe"], windowsHide: true })
  const timeoutMs = Math.max(10_000, Math.min(msg.timeoutMs || 600_000, 600_000))
  const job: Job = { child, dir, cancelled: false, timer: setTimeout(() => stop(child), timeoutMs) }
  jobs.set(jobId, job)
  console.log(`▸ ${cli} job ${jobId.slice(0, 8)} started`)

  let output = ""
  const pending: Record<"stdout" | "stderr", string> = { stdout: "", stderr: "" }
  const flush = () => {
    for (const stream of ["stdout", "stderr"] as const) {
      if (pending[stream]) send({ type: "chunk", jobId, stream, data: pending[stream] })
      pending[stream] = ""
    }
  }
  const flusher = setInterval(flush, FLUSH_MS)
  const onData = (stream: "stdout" | "stderr") => (buf: Buffer) => {
    const text = buf.toString("utf8")
    pending[stream] += text
    if (stream === "stdout") {
      output += text
      if (output.length > MAX_OUTPUT) output = output.slice(-MAX_OUTPUT)
    }
  }
  child.stdout?.on("data", onData("stdout"))
  child.stderr?.on("data", onData("stderr"))
  child.stdin?.on("error", () => undefined)
  child.stdin?.end(prompt.endsWith("\n") ? prompt : prompt + "\n")

  const finish = async (exitCode: number | null, error?: string) => {
    if (!jobs.has(jobId)) return
    jobs.delete(jobId)
    clearTimeout(job.timer)
    clearInterval(flusher)
    flush()
    if (error) send({ type: "error", jobId, message: error })
    else send({ type: "done", jobId, exitCode, output })
    console.log(`▪ ${cli} job ${jobId.slice(0, 8)} ${error ? `failed: ${error}` : `exited ${exitCode}`}`)
    await rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
  child.on("error", (err) => void finish(null, `Couldn't start ${cli}: ${err.message}`))
  child.on("close", (code) => void finish(code, job.cancelled ? "Cancelled." : undefined))
}

function cancel(jobId: string) {
  const job = jobs.get(jobId)
  if (!job) return
  job.cancelled = true
  stop(job.child)
}

// ── Connection with backoff ────────────────────────────────────────────────

let attempt = 0
let heartbeat: NodeJS.Timeout | undefined
let shuttingDown = false

function connect() {
  const url = bridgeUrl()
  const ws = new WebSocket(url, {
    headers: { authorization: `Bearer ${SECRET}`, "x-kestrel-user": USER },
    handshakeTimeout: 15_000,
  })
  socket = ws

  ws.on("open", () => {
    attempt = 0
    const clis = detectClis()
    console.log(`connected to ${BASE} as ${USER} · CLIs: ${clis.join(", ") || "none found"}`)
    send({ type: "hello", protocol: PROTOCOL, version: VERSION, host: hostname(), platform: platform(), clis })
    clearInterval(heartbeat)
    heartbeat = setInterval(() => {
      send({ type: "pong", at: Date.now() })
      ws.ping()
    }, HEARTBEAT_MS)
  })

  ws.on("message", (raw) => {
    let msg: Down
    try {
      msg = JSON.parse(raw.toString()) as Down
    } catch {
      return
    }
    if (msg.type === "run") void run(msg).catch((err: unknown) => send({ type: "error", jobId: msg.jobId, message: String(err) }))
    else if (msg.type === "cancel") cancel(msg.jobId)
    else if (msg.type === "ping") send({ type: "pong", at: Date.now() })
  })

  ws.on("unexpected-response", (_req, res) => {
    const hint = res.statusCode === 401 ? " (check BRIDGE_SECRET)" : res.statusCode === 403 ? " (check KESTREL_USER)" : ""
    console.error(`bridge refused: HTTP ${res.statusCode}${hint}`)
  })
  ws.on("error", (err) => console.error(`connection error: ${err.message}`))
  ws.on("close", (code) => {
    clearInterval(heartbeat)
    // The Worker drops jobs with the socket, so stop local runs too.
    for (const id of jobs.keys()) cancel(id)
    if (shuttingDown) return
    if (code === 4000) {
      console.error("Another bridge connected for this user. Exiting.")
      process.exit(0)
    }
    const delay = Math.min(30_000, 1_000 * 2 ** attempt++) * (0.5 + Math.random() / 2)
    console.log(`disconnected (${code}); retrying in ${Math.round(delay / 1000)}s`)
    setTimeout(connect, delay)
  })
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    shuttingDown = true
    for (const id of jobs.keys()) cancel(id)
    socket?.close(1000, "bridge stopped")
    setTimeout(() => process.exit(0), 500).unref()
  })
}

console.log(`kestrel bridge ${VERSION}`)
connect()
