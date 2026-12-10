import { bindings, defineConfig, exports } from "cf/config"

const WORKER_NAME = "kestrel"

/**
 * Cloudflare project config, read by the `cf` CLI and the Cloudflare Vite
 * plugin. It replaces wrangler.jsonc.
 *
 * One Worker serves everything: the React SPA (static assets), the agent
 * WebSockets (`/agents/*`), webhooks (`/api/hooks/*`), the local CLI bridge
 * (`/api/bridge`), and the two Durable Objects behind them.
 */
export default defineConfig({
  worker: {
    name: WORKER_NAME,
    compatibilityDate: "2026-09-01",
    // Never add "experimental": Cloudflare refuses the deploy (error 10021).
    compatibilityFlags: [
      "nodejs_compat",
      "durable_object_io_tasks_prevent_eviction",
    ],
    entrypoint: "./src/server.ts",
    observability: { enabled: true },
    previewUrls: false,
    // The SPA: unknown paths serve index.html; the Worker answers its own
    // routes first.
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/agents/*", "/api/*"],
    },
    exports: {
      // One per user: bot roster, Mission Board, skills, bridge state.
      UserHub: exports.durableObject({ storage: "sqlite" }),
      // One per bot (`<userId>:<botId>`): chat, workspace, rules, browser.
      BotAgent: exports.durableObject({ storage: "sqlite" }),
    },
    env: {
      // Workers AI + AI Gateway for every model call. Remote-only in dev.
      AI: bindings.ai({ dev: { remote: true } }),
      // Browser Run: Quick Actions, Chromium sessions, Live View.
      BROWSER: bindings.browser({ dev: { remote: true } }),
      // Dynamic Workers: the bot's shell and JavaScript sandbox.
      LOADER: bindings.workerLoader(),
      UserHub: bindings.durableObject({
        worker: WORKER_NAME,
        exportName: "UserHub",
      }),
      BotAgent: bindings.durableObject({
        worker: WORKER_NAME,
        exportName: "BotAgent",
      }),
      // Primary chat model. "@cf/..." runs on Workers AI; "<provider>/<model>"
      // goes through AI Gateway (Unified Billing or a stored provider key).
      MODEL: bindings.text("@cf/deepseek-ai/deepseek-v4.1-flash-1017"),
      // Cheap model for routines and the webhook gatekeeper. Empty = MODEL.
      BACKGROUND_MODEL: bindings.text("@cf/meta/llama-4-scout-17b-16e-instruct"),
      // Workers AI model a turn retries on when a third-party model fails.
      FALLBACK_MODEL: bindings.text("@cf/deepseek-ai/deepseek-v4.1-flash-1017"),
      // AI Gateway id. Empty = "default", created on first use.
      AI_GATEWAY_ID: bindings.text(""),
      // Quick Action engine tried first: "kitesurf" (cheap) or "chromium".
      QUICK_ACTION_ENGINE: bindings.text("kitesurf"),
      // Cloudflare Access. When both are set every request needs a valid
      // Access JWT; otherwise everyone is the "demo" user (local dev).
      ACCESS_TEAM_DOMAIN: bindings.text(""),
      ACCESS_AUD: bindings.text(""),
      // Shared secret the local CLI bridge presents on /api/bridge.
      BRIDGE_SECRET: bindings.secret(),
    },
  },
})
