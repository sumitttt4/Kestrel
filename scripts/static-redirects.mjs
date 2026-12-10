// Finishes `pnpm build:static` for Cloudflare Pages.
//
// /app needs the Worker, so a static host sends it to the in-memory /demo.
// There is deliberately no `/* /index.html 200` rule and no 404.html: Pages
// serves index.html for unmatched routes on its own, and flags that rule
// as an infinite loop.
import { existsSync, rmSync, writeFileSync } from "node:fs"

const out = new URL("../dist-static/", import.meta.url)

if (!existsSync(new URL("index.html", out))) {
  console.error("dist-static/index.html is missing: run `vite build --mode static` first.")
  process.exit(1)
}

// A 404.html would turn off Pages' SPA fallback, so make sure there is none.
rmSync(new URL("404.html", out), { force: true })

writeFileSync(new URL("_redirects", out), "/app /demo 302\n/app/* /demo 302\n")
console.log("Wrote dist-static/_redirects")
