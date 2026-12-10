import { defineConfig, loadEnv, type Plugin, type PluginOption } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { cloudflare } from "@cloudflare/vite-plugin"
import agents from "agents/vite"

/** Where the site is served. Social cards need absolute URLs, so a custom
 *  domain only needs `VITE_SITE_URL=https://example.com` at build time. */
const DEFAULT_SITE_URL = "https://kestrel-96h.pages.dev"

/** Fills `%SITE_URL%` in index.html (the og:/twitter: URLs). */
function siteUrl(url: string): Plugin {
  return {
    name: "kestrel-site-url",
    transformIndexHtml: (html) => html.replaceAll("%SITE_URL%", url),
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_")
  const url = (env.VITE_SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, "")

  // `vite build --mode static` (pnpm build:static) builds only the browser
  // SPA, for static hosting such as Cloudflare Pages: the landing page and
  // the in-memory /demo work there, /app needs the Worker. No Worker, no
  // bindings and no Cloudflare credentials are involved.
  const isStatic = mode === "static"

  const plugins: PluginOption[] = [
    // TC39 decorator transform for `@callable()`. Must stay.
    agents(),
    ...(isStatic ? [] : [cloudflare()]),
    tailwindcss(),
    react(),
    siteUrl(url),
  ]

  return {
    // `cf dev` does not forward --port, so set it here.
    server: { port: 3000 },
    resolve: { tsconfigPaths: true },
    plugins,
    ...(isStatic && {
      build: { outDir: "dist-static", emptyOutDir: true },
    }),
  }
})
