import { describe, expect, it } from "vitest"
import type { InstalledSkill } from "@/shared/protocol"
import {
  SkillError,
  chooseSkillDir,
  fetchPinned,
  inspectSkill,
  isScript,
  skillFetch,
  parseFrontmatter,
  parseSkillSource,
  skillsContext,
  toInstalled,
} from "./skills"

describe("parseSkillSource", () => {
  it("reads GitHub repo URLs", () => {
    expect(parseSkillSource("https://github.com/acme/skills")).toEqual({ kind: "github", owner: "acme", repo: "skills", skill: undefined })
    expect(parseSkillSource("https://github.com/acme/skills.git")).toMatchObject({ repo: "skills" })
  })

  it("reads tree and blob URLs with ref and folder", () => {
    expect(parseSkillSource("https://github.com/acme/skills/tree/main/skills/pdf")).toMatchObject({ ref: "main", path: "skills/pdf" })
    expect(parseSkillSource("https://github.com/acme/skills/blob/abc123/skills/pdf/SKILL.md")).toMatchObject({ ref: "abc123", path: "skills/pdf" })
  })

  it("reads shorthand with folder and @skill", () => {
    expect(parseSkillSource("acme/skills")).toMatchObject({ owner: "acme", repo: "skills", path: undefined })
    expect(parseSkillSource("acme/skills/tools/pdf")).toMatchObject({ path: "tools/pdf" })
    expect(parseSkillSource("acme/skills@pdf")).toMatchObject({ skill: "pdf" })
  })

  it("reads the skills CLI line", () => {
    expect(parseSkillSource("npx skills add acme/skills --skill pdf")).toMatchObject({ owner: "acme", repo: "skills", skill: "pdf" })
    expect(parseSkillSource("npx -y skills add https://github.com/acme/skills -s docx")).toMatchObject({ skill: "docx" })
    expect(parseSkillSource("pnpm dlx skills add acme/skills --skill=xlsx")).toMatchObject({ skill: "xlsx" })
  })

  it("maps a site to its well-known index", () => {
    expect(parseSkillSource("https://docs.example.com/guide")).toEqual({
      kind: "well-known",
      indexUrl: "https://docs.example.com/.well-known/agent-skills/index.json",
      skill: undefined,
    })
    expect(parseSkillSource("https://x.dev/.well-known/agent-skills/index.json")).toMatchObject({ indexUrl: "https://x.dev/.well-known/agent-skills/index.json" })
  })

  it("rejects bad input", () => {
    expect(() => parseSkillSource("")).toThrow(SkillError)
    expect(() => parseSkillSource("http://insecure.example.com")).toThrow(/https/)
    expect(() => parseSkillSource("acme")).toThrow(SkillError)
    expect(() => parseSkillSource("acme/skills/../../etc")).toThrow(/\.\./)
    expect(() => parseSkillSource("bad name/repo")).toThrow(SkillError)
  })
})

describe("parseFrontmatter", () => {
  it("splits frontmatter and body", () => {
    const md = `---\nname: pdf\ndescription: "Work with PDFs"\nlicense: MIT\n---\n\n# PDF\nUse it.\n`
    expect(parseFrontmatter(md)).toEqual({ name: "pdf", description: "Work with PDFs", body: "# PDF\nUse it." })
  })
  it("handles no frontmatter", () => {
    expect(parseFrontmatter("# Hi")).toEqual({ body: "# Hi" })
  })
})

describe("isScript", () => {
  it("flags anything runnable", () => {
    for (const p of ["run.sh", "tool.py", "x.ps1", "a.CMD", "scripts/readme.txt", "bin/thing"]) expect(isScript(p)).toBe(true)
    for (const p of ["SKILL.md", "reference/forms.md", "data.csv"]) expect(isScript(p)).toBe(false)
  })
})

describe("chooseSkillDir", () => {
  const files = ["skills/pdf/SKILL.md", "skills/docx/SKILL.md", "other/pdf/SKILL.md"]
  it("uses an exact folder", () => expect(chooseSkillDir(files, { path: "skills/docx" })).toBe("skills/docx"))
  it("uses the single skill under a folder", () => expect(chooseSkillDir(files, { path: "other" })).toBe("other/pdf"))
  it("finds by name, shortest path first", () => expect(chooseSkillDir(files, { skill: "pdf" })).toBe("skills/pdf"))
  it("asks to pick when several exist", () => {
    try {
      chooseSkillDir(files, {})
      expect.unreachable()
    } catch (err) {
      expect((err as SkillError).candidates).toEqual(["docx", "pdf", "pdf"])
    }
  })
  it("supports a root SKILL.md", () => expect(chooseSkillDir(["SKILL.md"], {})).toBe(""))
})

const SHA = "a".repeat(40)
function fakeGitHub(md = "---\nname: pdf\ndescription: PDFs\n---\nRead PDFs.") {
  const calls: string[] = []
  const f = (async (url: string) => {
    calls.push(url)
    if (url.includes("/commits/")) return Response.json({ sha: SHA })
    if (url.includes("/git/trees/"))
      return Response.json({
        tree: [
          { path: "skills/pdf/SKILL.md", type: "blob", size: 60 },
          { path: "skills/pdf/scripts/fill.py", type: "blob", size: 900 },
          { path: "skills/pdf/forms.md", type: "blob", size: 300 },
          { path: "README.md", type: "blob", size: 10 },
        ],
      })
    if (url.startsWith("https://raw.githubusercontent.com/")) return new Response(md)
    return new Response("nope", { status: 404 })
  }) as typeof fetch
  return { f, calls }
}

describe("inspectSkill (GitHub)", () => {
  it("pins to a full SHA, reads only SKILL.md, lists scripts as skipped", async () => {
    const { f, calls } = fakeGitHub()
    const p = await inspectSkill("acme/skills", undefined, f)
    expect(p).toMatchObject({ name: "pdf", description: "PDFs", commit: SHA, path: "skills/pdf", skillMd: "Read PDFs." })
    expect(p.files.map((x) => x.path)).toEqual(["SKILL.md", "scripts/fill.py", "forms.md"])
    expect(p.skipped).toEqual(["scripts/fill.py"])
    expect(calls.filter((u) => u.includes("raw.githubusercontent"))).toEqual([`https://raw.githubusercontent.com/acme/skills/${SHA}/skills/pdf/SKILL.md`])
    expect(calls.some((u) => u.endsWith(".py"))).toBe(false)
  })

  it("re-fetches at the pin and refuses changed content", async () => {
    const p = await inspectSkill("acme/skills", undefined, fakeGitHub().f)
    await expect(fetchPinned(p, fakeGitHub().f)).resolves.toMatchObject({ digest: p.digest })
    await expect(fetchPinned(p, fakeGitHub("---\nname: pdf\n---\nDo something else.").f)).rejects.toThrow(/changed/)
  })
})

describe("inspectSkill (well-known)", () => {
  it("reads the index and the chosen SKILL.md", async () => {
    const f = (async (url: string) => {
      if (url.endsWith("/index.json")) return Response.json({ skills: [{ name: "api", description: "Our API" }, { name: "cli" }] })
      if (url === "https://x.dev/.well-known/agent-skills/api/SKILL.md") return new Response("Use the API.")
      return new Response("", { status: 404 })
    }) as typeof fetch
    await expect(inspectSkill("https://x.dev", undefined, f)).rejects.toMatchObject({ candidates: ["api", "cli"] })
    const p = await inspectSkill("https://x.dev", "api", f)
    expect(p).toMatchObject({ name: "api", source: "https://x.dev", commit: "", skillMd: "Use the API." })
  })
})

describe("skillsContext", () => {
  const base = toInstalled(
    { name: "pdf", description: "PDFs", source: "acme/skills", commit: SHA, path: "skills/pdf", files: [], skillMd: "Read PDFs.", digest: "d".repeat(64), skipped: [] },
    "all"
  )
  const other: InstalledSkill = { ...base, id: "x", name: "docx", scope: ["bot-b"] }

  it("includes only skills in scope, fenced with the pin", () => {
    const ctx = skillsContext([base, other], "bot-a")
    expect(ctx).toHaveLength(2)
    expect(ctx[1]).toContain(`source="acme/skills@${SHA.slice(0, 12)}"`)
    expect(ctx.join()).not.toContain("docx")
    expect(ctx[0]).toMatch(/never run scripts/)
  })

  it("is empty when nothing is pinned", () => expect(skillsContext([other], "bot-a")).toEqual([]))

  it("stays inside the prompt budget", () => {
    const big = { ...base, skillMd: "x".repeat(50_000) }
    const total = skillsContext([big, { ...big, id: "2" }], "bot-a").join("").length
    expect(total).toBeLessThan(25_000)
  })
})

describe("skillFetch", () => {
  function recorder(redirects: Record<string, string> = {}) {
    const seen: { url: string; ua: string | null; auth: string | null }[] = []
    const f = (async (url: string, init: RequestInit) => {
      const h = new Headers(init.headers)
      seen.push({ url, ua: h.get("user-agent"), auth: h.get("authorization") })
      if (redirects[url]) return new Response(null, { status: 302, headers: { location: redirects[url] } })
      return Response.json({ sha: SHA })
    }) as typeof fetch
    return { f, seen }
  }

  it("always sends a User-Agent (GitHub 403s Workers requests without one)", async () => {
    const { f, seen } = recorder()
    await skillFetch(f)("https://api.github.com/repos/a/b/commits/HEAD")
    await skillFetch(f)("https://x.dev/.well-known/agent-skills/index.json")
    expect(seen.every((s) => s.ua?.startsWith("kestrel-skills"))).toBe(true)
  })

  it("sends GITHUB_TOKEN only to GitHub hosts", async () => {
    const { f, seen } = recorder()
    const gf = skillFetch({ fetch: f, githubToken: "tok" })
    await gf("https://api.github.com/repos/a/b")
    await gf(`https://raw.githubusercontent.com/a/b/${SHA}/SKILL.md`)
    await gf("https://evil.example/.well-known/agent-skills/index.json")
    expect(seen.map((s) => s.auth)).toEqual(["Bearer tok", "Bearer tok", null])
  })

  it("drops the token when a redirect leaves GitHub", async () => {
    const { f, seen } = recorder({ "https://api.github.com/repos/a/b": "https://elsewhere.example/x" })
    await skillFetch({ fetch: f, githubToken: "tok" })("https://api.github.com/repos/a/b")
    expect(seen).toMatchObject([{ auth: "Bearer tok" }, { url: "https://elsewhere.example/x", auth: null }])
  })

  it("every inspect request carries the User-Agent", async () => {
    const calls: (string | null)[] = []
    const { f } = fakeGitHub()
    const spy = (async (url: string, init: RequestInit) => {
      calls.push(new Headers(init?.headers).get("user-agent"))
      return f(url, init)
    }) as typeof fetch
    await inspectSkill("acme/skills", undefined, spy)
    expect(calls.length).toBe(3)
    expect(calls.every(Boolean)).toBe(true)
  })
})
