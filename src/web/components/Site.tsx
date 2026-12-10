import { useEffect, useRef, useState } from "react"
import { Check, Copy } from "lucide-react"
import { linkProps } from "../lib/router"
import { cx } from "../lib/ui"
import { Wordmark } from "./Brand"

/** Shared pieces of the public site: the landing page and /docs. */

export const REPO_URL = "https://github.com/sumitttt4/Kestrel"

/**
 * False in the static Pages build (`vite build --mode static`), which has no
 * Worker: there /app only redirects to /demo, so "Sign in" would mislead.
 */
export const HAS_APP = import.meta.env.MODE !== "static"

/**
 * The top bar of the public pages. On the landing page the section links
 * are in-page anchors; elsewhere they go back to "/" and scroll there.
 */
export function SiteNav({ page }: { page: "landing" | "docs" }) {
  const anchor = (id: string) => (page === "landing" ? { href: `#${id}` } : linkProps(`/#${id}`))
  const item = "rounded-md px-3 py-1.5 text-ink-2 transition-colors hover:text-ink"
  return (
    <header className={cx("top-0 z-30 border-b border-divider bg-canvas", page === "docs" ? "sticky" : "relative")}>
      <div className="mx-auto flex h-14 max-w-[1120px] items-center justify-between px-6">
        <a {...linkProps("/")} aria-label="Kestrel home" className="rounded-md">
          <Wordmark />
        </a>
        <nav className="flex items-center gap-1 text-[13px]">
          <a {...anchor("how")} className={cx(item, "hidden md:block")}>How it works</a>
          <a {...anchor("run")} className={cx(item, "hidden lg:block")}>Free vs. cloud</a>
          <a {...linkProps("/docs")} className={cx(item, page === "docs" && "text-ink")} aria-current={page === "docs" ? "page" : undefined}>
            Docs
          </a>
          <a href={REPO_URL} className={cx(item, "hidden sm:block")} target="_blank" rel="noreferrer">
            GitHub
          </a>
          {HAS_APP && (
            <a {...linkProps("/app")} className={cx(item, "hidden md:block")}>
              Sign in
            </a>
          )}
          <a {...linkProps("/demo")} className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 font-semibold whitespace-nowrap text-on-accent transition-colors duration-150 hover:bg-accent-hover">
            Try live demo
          </a>
        </nav>
      </div>
    </header>
  )
}

/** After an in-app jump to "/#id" (or a load with a hash), scroll to that section. */
export function useScrollToHash() {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1))
    if (!id) {
      window.scrollTo(0, 0)
      return
    }
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView())
  }, [])
}

/**
 * A command block with a copy button. `label` names the shell or file
 * ("bash", "PowerShell", ".dev.vars"); `prompt` adds a "$ " before each line.
 */
export function CodeBlock({ code, label, prompt = false, className }: { code: string; label?: string; prompt?: boolean; className?: string }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
    } catch {
      // Clipboard blocked (insecure origin, permissions): select the text instead.
      return
    }
    setCopied(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 1600)
  }

  return (
    <div className={cx("group relative overflow-hidden rounded-xl border border-line bg-code", className)}>
      {label && <div className="border-b border-divider px-4 py-1.5 font-mono text-[11px] text-muted">{label}</div>}
      <pre className="overflow-x-auto px-4 py-3 pr-12 font-mono text-[12.5px] leading-relaxed text-ink">
        <code>
          {prompt
            ? code.split("\n").map((line, i) => (
                <span key={i} className="block">
                  <span className="text-accent-text select-none">$ </span>
                  {line}
                </span>
              ))
            : code}
        </code>
      </pre>
      <button
        type="button"
        onClick={() => void copy()}
        aria-label={copied ? "Copied" : "Copy to clipboard"}
        title={copied ? "Copied" : "Copy"}
        className={cx(
          "absolute right-2 inline-flex size-8 items-center justify-center rounded-lg border border-line bg-raised text-ink-2 transition-colors hover:bg-hover hover:text-ink focus-visible:border-line-focus",
          label ? "top-9" : "top-2",
        )}
      >
        {copied ? <Check size={14} className="text-dot-working" /> : <Copy size={14} />}
      </button>
      <span className="sr-only" aria-live="polite">
        {copied ? "Copied to clipboard" : ""}
      </span>
    </div>
  )
}
