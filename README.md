# kestrel

**A visual workbench for autonomous AI teammates, on Cloudflare Workers.**

[![CI](https://github.com/sumitttt4/Kestrel/actions/workflows/ci.yml/badge.svg)](https://github.com/sumitttt4/Kestrel/actions/workflows/ci.yml)

**[Live demo](https://kestrel-96h.pages.dev/demo) · [Docs: free vs. cloud](https://kestrel-96h.pages.dev/docs)**

Kestrel gives each bot a job, a workspace and a real browser. You watch every step it takes, approve anything risky, and take over the browser when a site wants your password. It is open source and runs entirely in your own Cloudflare account.

- **Workbench:** a resizable 3-pane view. On the left is the bot roster, in the middle the live action stream, and on the right a canvas with the browser, workspace files and artifacts.
- **Mission Board:** one board across all bots, with Queued, Working, Needs Attention and Completed columns.
- **Permissions:** you set `allow`, `ask first` or `block` for each kind of action. *Ask first* pauses the step on an Approval Card.
  - A loop guard stops repeated or ping-pong tool calls.
  - Every turn has a step limit.
  - Background runs can never do anything that is set to *ask first*.
- **Browser:** quick reads go through Browser Run Quick Actions (Kitesurf first, then Chromium as a fallback).
  - Each bot keeps a persistent Chromium session that you can watch through Live View.
  - If a page needs a login, the bot pauses and hands the browser to you; once you press **I'm done**, the bot carries on. Your password never reaches the model.
- **Sandbox:** each bot has its own `/workspace`, backed by Durable Object storage. Code runs in Dynamic Workers (a shell and a JavaScript backend).
- **Routines and webhooks:** bots can run on cron or interval schedules, and each bot can have its own webhook URL. A cheap background model acts as a gatekeeper: for each event it answers `IGNORE` or `WAKE` with a one-line reason, so the main model only runs when there is real work.
- **Skills:** these are read-only instructions pinned to an exact commit SHA. You can add them from:
  - a GitHub URL
  - an `npx skills add …` line
  - a site's `/.well-known/agent-skills/index.json`

  Kestrel never runs scripts that come with a skill.
- **Local CLI bridge:** this sends heavy work to the `claude`, `codex` or `gemini` CLI you are already signed in to. When the bridge is offline, the cloud model does the work instead.

## Stack

| Part | Tech |
|---|---|
| Runtime | One Cloudflare Worker, two SQLite-backed Durable Objects |
| Agents | `agents` (Agents SDK), `@cloudflare/think`, `@cloudflare/computer` |
| Models | AI Gateway / Workers AI via `createAI` (`MODEL`, `BACKGROUND_MODEL`, `FALLBACK_MODEL`) |
| Browser | Browser Run (Quick Actions, Chromium sessions, Live View) |
| Frontend | React 19, Vite 8, Cloudflare Vite plugin 2.0, Tailwind v4, Lucide, Paper shaders |
| CLI | `cf` (no `wrangler.jsonc`: bindings live in `cloudflare.config.ts`) |

### Architecture

```
browser ──WS──▶ Worker (src/server.ts) ──▶ UserHub  (1 per user: roster, board, skills, bridge)
                    │                    └▶ BotAgent (1 per bot: think loop, /workspace, rules,
                    │                                 routines, webhook, browser, approvals)
                    ├─ /api/hooks/:botId/:token  → gatekeeper → wake the bot
                    └─ /api/bridge (WS, Bearer)  ◀── packages/bridge on your machine
```

All wire types live in `src/shared/protocol.ts`.

## Live demo

Try it at <https://kestrel-96h.pages.dev/demo>. `/demo` runs the real workbench screens on an in-memory store in your browser tab. It has three sample bots, an approval card, a sign-in takeover, a `/workspace` file tree, the Mission Board and the skill inspector. Approve, Deny, I'm done and typed prompts all respond with scripted, streamed replies.

The demo never calls `/agents/*` or `/api/*`, never opens a WebSocket, and never touches Durable Objects, Browser Run or AI Gateway, so it costs nothing to host. Its code is a separate lazy chunk (`src/web/demo/`); the landing page and `/app` don't load it. Reloading starts it over.

`/` and `/demo` stay public after you lock the real app with Cloudflare Access (see [Deploy 24/7 on Cloudflare](#deploy-247-on-cloudflare-5mo)).

Check it end to end (needs Playwright with Chromium):

```bash
pnpm build
```

```bash
pnpm check:demo
```

### Landing art

The hero and footer engravings live in `public/art/` (`statue.jpg`, `aqueduct.jpg`) and are recoloured into the site's blue in the browser (`src/web/components/Engraving.tsx`). To swap them, keep a flat backdrop and set its luminance (`sky`) in `Landing.tsx` so it blends into the band. Without the files, both bands fall back to centred text.

## Run it

Two real ways to run Kestrel. The full guide, with copy buttons, is at [/docs](https://kestrel-96h.pages.dev/docs).

| | **Local & free** | **24/7 cloud** |
|---|---|---|
| Cost | **$0/mo** | **$5/mo** (Cloudflare Workers Paid) |
| Where | Your laptop (Windows, macOS or Linux) | Your own Cloudflare account |
| Bots run | While your laptop and `pnpm dev` run | Around the clock |
| Heavy work | Your `claude`, `codex` or `gemini` CLI via `pnpm bridge`, at no extra API cost | Same bridge while your laptop is awake; the cloud model otherwise |
| Includes | The full `/app` workbench | Durable Objects, Browser Run with Live View takeover, schedules, webhooks, Dynamic Workers code runs |
| Access control | Local `demo` user | Free Cloudflare Access on `/app`, `/agents/*` and `/api/*`; `/` and `/demo` stay public |

Cloud cost breakdown:

| What | Cost |
|---|---|
| Workers Paid plan (includes a monthly usage allowance) | $5/mo |
| Cloudflare Access, Zero Trust free plan (up to 50 users) | $0 |
| Local CLI bridge while your laptop is awake | $0 extra |
| Background model for schedules and webhooks while it sleeps | Usually pennies/mo |
| Heavy model or browser use beyond the allowance | Billed by use |

Prices are Cloudflare's and can change; see [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/). Hosting just `/` and `/demo` on Cloudflare Pages is also $0 (see [below](#host-your-own-public-demo-0)).

### Local & free ($0/mo)

You need Node 22+, pnpm 10 (`corepack enable`), Git and a free Cloudflare account. Workers and Durable Objects run on your machine; the `AI` and `BROWSER` bindings always call Cloudflare, so `pnpm dev` needs you signed in. Light use fits in the free daily allowances.

```bash
git clone https://github.com/sumitttt4/Kestrel.git
```

```bash
cd Kestrel && pnpm install
```

```bash
cp .dev.vars.example .dev.vars
```

On Windows (PowerShell) use `Copy-Item .dev.vars.example .dev.vars`. Then set `BRIDGE_SECRET` in `.dev.vars` to a long random string (`openssl rand -hex 32`).

```bash
npx cf auth login
```

```bash
pnpm dev
```

Open <http://localhost:3000/app>. With no Access configured, you are the local `demo` user. To send heavy work to your CLI subscription, run `pnpm bridge` in a second terminal (see [Local CLI bridge](#local-cli-bridge)).

`.dev.vars` keys (never commit this file):

| Key | Local | Production | Purpose |
|---|---|---|---|
| `BRIDGE_SECRET` | set it (for the bridge) | required secret | Shared secret the local bridge sends as a Bearer token. |
| `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` | leave empty | required to lock `/app` | Turn on Access JWT checks. Empty means the `demo` user. |
| `AI_GATEWAY_ID` | optional | optional | Route model calls through this AI Gateway (empty uses `default`). |
| `GITHUB_TOKEN` | optional | optional secret | Read-only token for skill installs, to avoid GitHub's anonymous rate limit. |

No AI provider keys are needed: `@cf/…` models run on Workers AI. For a model like `anthropic/…`, set it as `MODEL` and keep the provider key in AI Gateway (or use its Unified Billing).

Other commands:

```bash
pnpm typecheck
```

```bash
pnpm test
```

```bash
pnpm build
```

### Deploy 24/7 on Cloudflare ($5/mo)

Subscribe to Workers Paid first; the free plan's daily limits are too tight for bots that run all day.

1. Sign in and, optionally, create an AI Gateway (then set `AI_GATEWAY_ID: "kestrel"` in `cloudflare.config.ts`):

   ```bash
   npx cf auth login
   ```

   ```bash
   npx cf ai-gateway gateways create --id kestrel
   ```

2. Put production secrets in `.dev.vars.production` (git-ignored), with a different `BRIDGE_SECRET` from your local one, then deploy the Worker named `kestrel`:

   ```bash
   npx cf deploy --secrets-file .dev.vars.production
   ```

   Until step 4 is done, anyone with the URL can use `/app`, so finish locking it before you share it.

3. Lock it with Cloudflare Access. Use a **self-hosted Access application on a public hostname**, not the Worker-level Access switch (that locks the whole Worker, landing page and `/demo` included). A self-hosted app needs a hostname on a domain in your account, so first add one under Workers → kestrel → Settings → Domains & Routes.
   - In Zero Trust → Access → Applications, add a **Self-hosted** application with three public hostnames on that domain, at the paths `app`, `agents` and `api`, and an Allow policy for your email.
   - Add a second self-hosted application for the paths `api/bridge` and `api/hooks` with a **Bypass** policy for everyone. The bridge and webhook senders can't sign in to Access; the Worker checks `BRIDGE_SECRET` and each bot's own webhook token instead.
4. Set `ACCESS_TEAM_DOMAIN` (e.g. `yourteam.cloudflareaccess.com`) and `ACCESS_AUD` (the application's AUD tag) in `cloudflare.config.ts`, and deploy again. From then on each signed-in email gets its own hub and bots.

`pnpm run deploy` also works (it runs `cf deploy`); use `pnpm run deploy`, not `pnpm deploy`, which is a pnpm builtin. You can also add secrets in the dashboard (Workers → kestrel → Settings → Variables and Secrets).

### Host your own public demo ($0)

The landing page, `/demo` and `/docs` run entirely in the browser, so they can be hosted for free on Cloudflare Pages without the Worker:

```bash
pnpm run build:static
```

This builds into `dist-static/` with no Cloudflare credentials. In Pages, set the build command to `pnpm run build:static`, the output directory to `dist-static`, and the environment variable `NODE_VERSION=22`. Its `_redirects` sends `/app` to `/demo`, since the real workbench needs the Worker; Pages serves `index.html` for every other route on its own, so refreshing `/demo` or `/docs` works.

Link previews (`public/og.png` plus Open Graph and Twitter tags) use absolute URLs based on `https://kestrel-96h.pages.dev`. On a custom domain, set `VITE_SITE_URL` (for example `https://kestrel.example.com`) in the Pages build environment.

### Configuration

Plain variables are set in `cloudflare.config.ts`:

| Name | Purpose |
|---|---|
| `MODEL` | The main model for chat turns |
| `BACKGROUND_MODEL` | Used for routines and the webhook gatekeeper |
| `FALLBACK_MODEL` | Retried if the main model fails |
| `AI_GATEWAY_ID` | Optional: route model calls through this AI Gateway |
| `QUICK_ACTION_ENGINE` | `kitesurf` (the default) or `chromium` |
| `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` | Turn on Cloudflare Access JWT checks. Each user can reach only their own hub and bots. |

Secrets:

- `BRIDGE_SECRET`: the shared secret for the local bridge.
- `GITHUB_TOKEN` (optional): a read-only token used only for `api.github.com` and `raw.githubusercontent.com` when inspecting skills. It lifts GitHub's 60-requests-per-hour anonymous limit, which shared egress IPs hit quickly. Without it, skill installs still work but may be rate-limited.

## Local CLI bridge

The bridge is a small Node program in `packages/bridge`. It opens one outbound WebSocket to your Worker; nothing listens on a local port.

```bash
KESTREL_URL=https://kestrel.<you>.workers.dev \
KESTREL_USER=you@example.com \
BRIDGE_SECRET=<same secret as the Worker> \
pnpm bridge
```

On Windows (PowerShell):

```powershell
$env:KESTREL_URL="https://kestrel.<you>.workers.dev"; $env:KESTREL_USER="you@example.com"; $env:BRIDGE_SECRET="<same secret as the Worker>"; pnpm bridge
```

`KESTREL_USER` is the email you sign in to Access with, or `demo` when Access is off. Next to a local `pnpm dev`, use `KESTREL_URL=http://localhost:3000` and the `BRIDGE_SECRET` from `.dev.vars`.

- It finds `claude`, `codex` and `gemini` on your `PATH`. On Windows it uses `PATHEXT`, so `.cmd` shims work.
- Each task runs in a fresh temp folder that is deleted afterwards. The prompt goes in over stdin, so no shell quoting is involved.
- It spawns CLIs through `cross-spawn` with `windowsHide`, so no console windows flash up.
- It removes `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY` and `GOOGLE_API_KEY` from the child environment, so your CLI subscription is used rather than an API key. Set `KESTREL_KEEP_API_KEYS=1` to keep them.
- Output streams back live to the bot's action stream.
- If the connection drops, it reconnects with backoff.

To use the bridge for a bot, open the bot's settings and turn on **Prefer my local CLI**. Heavy turns (coding, research, long requests) then go to the `local_cli` tool first. If the bridge is offline or the run fails, the cloud model does the work. `local_cli` is set to *ask first* by default.

## Security notes

- Agent state is broadcast to the browser, so secrets are never kept in state. Webhook tokens and the bridge secret stay in Durable Object storage or Worker secrets.
- Webhook URLs carry an unguessable per-bot token, which can be rotated. Payloads are capped at 64 KB.
- When a skill is installed, Kestrel fetches it again at the pinned commit and checks its digest. It only ever reads `SKILL.md`. Script files are listed as skipped and are never fetched.
- Sign-ins happen only in Live View, under your control.

## Credits

The architecture is inspired by [fayazara/coworkers](https://github.com/fayazara/coworkers) by Fayaz Ahmed, released under the MIT License, which served as the blueprint. All code in this repository was written from scratch, except two small components adapted from [elevenlabs/ui](https://github.com/elevenlabs/ui) (MIT, © 2025 Eleven Labs Inc.): the chat's stick-to-bottom `Conversation` (built on StackBlitz's MIT-licensed `use-stick-to-bottom`) and `ShimmeringText`, both in `src/web/components/ui/`, and the `FluidOrb` from [Rare UI](https://rareui.com) (`src/web/components/ui/fluid-orb.tsx`, © 2026 Swami Malode, MIT + Commons Clause + Attribution: that file keeps its own licence and isn't covered by Kestrel's MIT licence). The landing page's structure takes cues from DuskBot; no code, styles, art or copy were reused.

## License

MIT
