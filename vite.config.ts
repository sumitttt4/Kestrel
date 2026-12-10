import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { cloudflare } from "@cloudflare/vite-plugin"
import agents from "agents/vite"

export default defineConfig({
  // `cf dev` does not forward --port, so set it here.
  server: { port: 3000 },
  resolve: { tsconfigPaths: true },
  plugins: [
    // TC39 decorator transform for `@callable()`. Must stay.
    agents(),
    cloudflare(),
    tailwindcss(),
    react(),
  ],
})
