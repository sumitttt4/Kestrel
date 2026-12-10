import { Suspense, lazy } from "react"
import { matchRoute, usePath } from "./lib/router"

// The landing page and the app never load each other's code.
const Landing = lazy(() => import("./components/Landing").then((m) => ({ default: m.Landing })))
const AppShell = lazy(() => import("./AppShell"))

export function App() {
  const route = matchRoute(usePath())
  return (
    <Suspense fallback={<div className="h-full bg-canvas" />}>{route.name === "landing" ? <Landing /> : <AppShell />}</Suspense>
  )
}
