import { Suspense, lazy } from "react"
import { matchRoute, usePath } from "./lib/router"

// The landing page and the app never load each other's code.
const Landing = lazy(() => import("./components/Landing").then((m) => ({ default: m.Landing })))
// The self-hosting guide: static content, no network.
const Docs = lazy(() => import("./components/Docs").then((m) => ({ default: m.Docs })))
const AppShell = lazy(() => import("./AppShell"))
// The public demo: same screens, in-memory data, no network.
const DemoShell = lazy(() => import("./demo/DemoShell"))

export function App() {
  const route = matchRoute(usePath())
  return (
    <Suspense fallback={<div className="h-full bg-canvas" />}>{route.name === "landing" ? <Landing /> : route.name === "docs" ? <Docs /> : route.base === "/demo" ? <DemoShell /> : <AppShell />}</Suspense>
  )
}
