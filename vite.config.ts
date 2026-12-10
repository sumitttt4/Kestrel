import { defineConfig, type PluginOption } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { cloudflare } from "@cloudflare/vite-plugin"
import agents from "agents/vite"

export default defineConfig(({ mode }) => {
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
