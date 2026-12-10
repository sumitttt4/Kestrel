import { describe, expect, it } from "vitest"
import { childEnv, detectClis, findExecutable, resolveCli, stdinPayload } from "./cli.ts"
import type { Host } from "./cli.ts"

function host(platform: NodeJS.Platform, files: string[], env: NodeJS.ProcessEnv): Host {
  const set = new Set(files.map((f) => f.toLowerCase()))
  // NTFS is case-insensitive; POSIX is not.
  return { platform, env, isFile: (p) => (platform === "win32" ? set.has(p.toLowerCase()) : files.includes(p)) }
}

const npmWin = "C:\\Users\\me\\AppData\\Roaming\\npm"

describe("findExecutable on Windows", () => {
  const h = host("win32", [`${npmWin}\\claude`, `${npmWin}\\claude.cmd`, `${npmWin}\\codex.CMD`], {
    Path: `C:\\Windows\\system32;"${npmWin}"`,
    PATHEXT: ".COM;.EXE;.BAT;.CMD",
  })

  it("finds npm .cmd shims via PATHEXT, never the extensionless POSIX script", () => {
    expect(findExecutable("claude", h)).toBe(`${npmWin}\\claude.cmd`)
  })
  it("reads Path case-insensitively and strips quotes", () => {
    expect(findExecutable("codex", h)?.toLowerCase()).toBe(`${npmWin}\\codex.cmd`.toLowerCase())
  })
  it("defaults PATHEXT when it is missing", () => {
    const h2 = host("win32", [`${npmWin}\\gemini.cmd`], { PATH: npmWin })
    expect(findExecutable("gemini", h2)).toBe(`${npmWin}\\gemini.cmd`)
  })
  it("returns null when absent", () => expect(findExecutable("gemini", h)).toBeNull())
})

describe("findExecutable on POSIX", () => {
  const h = host("linux", ["/usr/local/bin/codex"], { PATH: "/usr/bin:/usr/local/bin" })
  it("finds plain executables", () => expect(findExecutable("codex", h)).toBe("/usr/local/bin/codex"))
  it("is case-sensitive", () => expect(findExecutable("Codex", h)).toBeNull())
})

describe("resolveCli", () => {
  const h = host("linux", ["/bin/claude", "/bin/codex", "/bin/gemini"], { PATH: "/bin" })

  it("claude: print mode, prompt on stdin", () => {
    expect(resolveCli("claude", h)).toEqual({ cli: "claude", program: "claude", command: "/bin/claude", args: ["-p", "--output-format", "text"] })
  })
  it("codex: works outside a git repo, ephemeral, reads stdin", () => {
    const args = resolveCli("codex", h)!.args
    expect(args[0]).toBe("exec")
    expect(args).toContain("--skip-git-repo-check")
    expect(args).toContain("--ephemeral")
    expect(args.at(-1)).toBe("-")
  })
  it("gemini: explicit headless -p with empty prompt (stdin is the prompt)", () => {
    expect(resolveCli("gemini", h)!.args).toEqual(["-p", "", "-o", "text"])
  })
  it("falls back to Antigravity's agy for the gemini slot", () => {
    const h2 = host("linux", ["/bin/agy"], { PATH: "/bin" })
    expect(resolveCli("gemini", h2)).toMatchObject({ program: "agy", command: "/bin/agy", args: ["-p", ""] })
    expect(detectClis(h2)).toEqual(["gemini"])
  })
  it("never puts the prompt in argv", () => {
    for (const cli of ["claude", "codex", "gemini"] as const) {
      expect(resolveCli(cli, h)!.args.join(" ")).not.toMatch(/secret|prompt text/)
    }
  })
})

describe("childEnv", () => {
  it("strips the bridge secret and API keys (any case), keeps the rest", () => {
    const env = childEnv({ PATH: "/bin", BRIDGE_SECRET: "s", OpenAI_Api_Key: "k", ANTHROPIC_API_KEY: "a", HOME: "/h" }, false)
    expect(env).toMatchObject({ PATH: "/bin", HOME: "/h", NO_COLOR: "1" })
    expect(env).not.toHaveProperty("BRIDGE_SECRET")
    expect(env).not.toHaveProperty("OpenAI_Api_Key")
    expect(env).not.toHaveProperty("ANTHROPIC_API_KEY")
  })
  it("keeps API keys on request but never the bridge secret", () => {
    const env = childEnv({ BRIDGE_SECRET: "s", OPENAI_API_KEY: "k" }, true)
    expect(env.OPENAI_API_KEY).toBe("k")
    expect(env).not.toHaveProperty("BRIDGE_SECRET")
  })
})

it("stdin payload ends in exactly one newline", () => {
  expect(stdinPayload("hi")).toBe("hi\n")
  expect(stdinPayload("hi\n")).toBe("hi\n")
})
