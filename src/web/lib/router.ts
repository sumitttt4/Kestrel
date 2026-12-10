import { useSyncExternalStore } from "react"

/** A tiny History API router: "/", "/docs", then "/app" or "/demo" with "/board" and "/bots/:id". */
const listeners = new Set<() => void>()

function subscribe(fn: () => void) {
  listeners.add(fn)
  window.addEventListener("popstate", fn)
  return () => {
    listeners.delete(fn)
    window.removeEventListener("popstate", fn)
  }
}

export function navigate(to: string, options: { replace?: boolean } = {}) {
  if (to === window.location.pathname + window.location.search) return
  if (options.replace) window.history.replaceState(null, "", to)
  else window.history.pushState(null, "", to)
  for (const fn of listeners) fn()
}

export function usePath() {
  return useSyncExternalStore(subscribe, () => window.location.pathname, () => "/")
}

/** The live app, or the public in-memory demo. Both share every screen. */
export type Base = "/app" | "/demo"

export type Route =
  | { name: "landing" }
  | { name: "docs" }
  | { name: "workbench"; base: Base; botId?: string }
  | { name: "board"; base: Base }

export function matchRoute(path: string): Route {
  if (path === "/docs" || path === "/docs/") return { name: "docs" }
  const m = path.match(/^\/(app|demo)(\/.*)?$/)
  if (!m) return { name: "landing" }
  const base = `/${m[1]}` as Base
  const rest = m[2] ?? ""
  if (rest === "/board" || rest === "/board/") return { name: "board", base }
  const bot = rest.match(/^\/bots\/([^/]+)\/?$/)
  if (bot) return { name: "workbench", base, botId: decodeURIComponent(bot[1]) }
  return { name: "workbench", base }
}

/** "/app" or "/demo", whichever the user is in. Links inside the app use it. */
export function useBase(): Base {
  const route = matchRoute(usePath())
  return route.name === "landing" || route.name === "docs" ? "/app" : route.base
}

/** Intercept plain left clicks on internal links. */
export function linkProps(to: string) {
  return {
    href: to,
    onClick: (e: React.MouseEvent<HTMLAnchorElement>) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      e.preventDefault()
      navigate(to)
    },
  }
}
