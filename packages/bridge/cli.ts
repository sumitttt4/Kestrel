/**
 * CLI discovery and invocation, kept pure so it can be tested for every
 * platform from any platform.
 *
 * Every CLI gets its prompt on stdin (never in argv), so there is no shell
 * quoting, no argv length limit and nothing for cmd.exe to reinterpret.
 * Flags were checked against each CLI's own `--help`:
 *   claude -p --output-format text          (print mode reads the prompt from stdin)
 *   codex exec --skip-git-repo-check --ephemeral --color never -
 *                                           (the temp dir is not a git repo; `-` = stdin)
 *   gemini -p "" -o text                    (headless; -p text is appended to stdin)
 *   agy -p ""                               (Antigravity CLI, used for "gemini" if
 *                                            gemini itself is not installed)
 */
import { existsSync, statSync } from "node:fs"
import { delimiter as posixDelimiter, join as joinPath, win32 } from "node:path"

export const CLIS = ["claude", "codex", "gemini"] as const
export type Cli = (typeof CLIS)[number]

/** Executables to try for each CLI slot, in order. */
export const CANDIDATES: Record<Cli, readonly string[]> = {
  claude: ["claude"],
  codex: ["codex"],
  gemini: ["gemini", "agy"],
}

const ARGS: Record<string, readonly string[]> = {
  claude: ["-p", "--output-format", "text"],
  codex: ["exec", "--skip-git-repo-check", "--ephemeral", "--color", "never", "-"],
  gemini: ["-p", "", "-o", "text"],
  agy: ["-p", ""],
}

export interface Host {
  platform: NodeJS.Platform
  env: NodeJS.ProcessEnv
  isFile: (path: string) => boolean
}

export const realHost: Host = {
  platform: process.platform,
  env: process.env,
  isFile: (p) => {
    try {
      return existsSync(p) && statSync(p).isFile()
    } catch {
      return false
    }
  },
}

/** Windows env names are case-insensitive: `Path` and `PATH` are the same. */
function envVar(env: NodeJS.ProcessEnv, name: string, windows: boolean) {
  if (!windows) return env[name]
  const key = Object.keys(env).find((k) => k.toUpperCase() === name)
  return key ? env[key] : undefined
}

/**
 * Find an executable on PATH. On Windows this honours PATHEXT, so npm's
 * `claude.cmd` / `codex.cmd` shims are found, and an extensionless file
 * (a POSIX shell script npm also writes) is never picked.
 */
export function findExecutable(name: string, host: Host = realHost): string | null {
  const windows = host.platform === "win32"
  const join = windows ? win32.join : joinPath
  const delimiter = windows ? ";" : posixDelimiter
  const exts = windows
    ? (envVar(host.env, "PATHEXT", true) ?? ".COM;.EXE;.BAT;.CMD").split(";").map((e) => e.trim()).filter(Boolean)
    : [""]
  for (const raw of (envVar(host.env, "PATH", windows) ?? "").split(delimiter)) {
    const dir = raw.trim().replace(/^"(.*)"$/, "$1")
    if (!dir) continue
    for (const ext of exts) {
      for (const candidate of new Set([join(dir, name + ext.toLowerCase()), join(dir, name + ext)])) {
        if (host.isFile(candidate)) return candidate
      }
    }
  }
  return null
}

export interface Invocation {
  cli: Cli
  /** Which executable answered: "agy" can stand in for "gemini". */
  program: string
  /** Absolute path to spawn. */
  command: string
  args: string[]
}

/** Resolve a CLI slot to an exact command line, or null if not installed. */
export function resolveCli(cli: Cli, host: Host = realHost): Invocation | null {
  for (const program of CANDIDATES[cli]) {
    const command = findExecutable(program, host)
    if (command) return { cli, program, command, args: [...ARGS[program]] }
  }
  return null
}

export function detectClis(host: Host = realHost): Cli[] {
  return CLIS.filter((c) => resolveCli(c, host) !== null)
}

/** Keys that would bill an API account instead of the CLI subscription. */
export const FOREIGN_KEYS = ["ANTHROPIC_API_KEY", "OPENAI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"] as const

/** The child's environment: no bridge secret, no stray API keys, no colour codes. */
export function childEnv(env: NodeJS.ProcessEnv, keepKeys: boolean): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = { ...env, NO_COLOR: "1", FORCE_COLOR: "0", CI: "1" }
  for (const k of Object.keys(out)) {
    const upper = k.toUpperCase()
    if (upper === "BRIDGE_SECRET" || (!keepKeys && (FOREIGN_KEYS as readonly string[]).includes(upper))) delete out[k]
  }
  return out
}

/** stdin always ends with a newline so line-reading CLIs see a full line, then EOF. */
export function stdinPayload(prompt: string) {
  return prompt.endsWith("\n") ? prompt : prompt + "\n"
}
