import { useSyncExternalStore } from "react"

/** A tiny History API router: enough for "/", "/app", "/app/board", "/app/bots/:id". */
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

export type Route =
  | { name: "landing" }
  | { name: "workbench"; botId?: string }
  | { name: "board" }

export function matchRoute(path: string): Route {
  if (path === "/app/board" || path === "/app/board/") return { name: "board" }
  const bot = path.match(/^\/app\/bots\/([^/]+)\/?$/)
  if (bot) return { name: "workbench", botId: decodeURIComponent(bot[1]) }
  if (path === "/app" || path.startsWith("/app/")) return { name: "workbench" }
  return { name: "landing" }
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
