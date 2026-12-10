# kestrel

**A visual workbench for autonomous AI teammates, on Cloudflare Workers.**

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

`/demo` runs the real workbench screens on an in-memory store in your browser tab. It has three sample bots, an approval card, a sign-in takeover, a `/workspace` file tree, the Mission Board and the skill inspector. Approve, Deny, I'm done and typed prompts all respond with scripted, streamed replies.

The demo never calls `/agents/*` or `/api/*`, never opens a WebSocket, and never touches Durable Objects, Browser Run or AI Gateway, so it costs nothing to host. Its code is a separate lazy chunk (`src/web/demo/`); the landing page and `/app` don't load it. Reloading starts it over.

`/` and `/demo` stay public after you lock the real app with Cloudflare Access (see [Deploy](#deploy)).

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

You need Node 22+, pnpm 10, and a Cloudflare account with Workers AI and Browser Run.

```bash
pnpm install
```

```bash
cp .dev.vars.example .dev.vars
```

`.dev.vars` keys (never commit this file):

| Key | Needed | Purpose |
|---|---|---|
| `BRIDGE_SECRET` | yes | Shared secret the local bridge sends. Make one with `openssl rand -hex 32`. |
| `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` | no | Turn on Access checks locally. Leave empty to be the `demo` user. |
| `AI_GATEWAY_ID` | no | Route model calls through this AI Gateway. |
| `GITHUB_TOKEN` | no | Read-only token for skill installs, to avoid GitHub's anonymous rate limit. |

```bash
npx wrangler login
```

```bash
pnpm dev
```

Open <http://localhost:3000> for the landing page, or `/app` for the workbench. The `AI` and `BROWSER` bindings are remote-only, so `pnpm dev` needs you to be logged in. With no Access configured, you are the local `demo` user.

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

```bash
pnpm run deploy
```

Use `pnpm run deploy`, not `pnpm deploy` (that one is a pnpm builtin).

### Deploy

1. Deploy the Worker (named `kestrel`):

   ```bash
   pnpm run deploy
   ```

2. Add the bridge secret, in the dashboard (Workers → kestrel → Settings → Variables and Secrets) or with:

   ```bash
   npx cf workers secrets update BRIDGE_SECRET --worker kestrel --type secret_text --text "<your secret>"
   ```

   The value ends up in your shell history; the dashboard avoids that.

3. In Cloudflare Zero Trust, create a self-hosted Access application on your Worker's hostname that covers only these paths: `/app*`, `/agents/*` and `/api/*`. Leave `/` and `/demo` out of it so the landing page and the in-memory demo stay public.
4. If you use webhooks or the local bridge, add a **Bypass** policy for `/api/hooks/*` and `/api/bridge`. Those callers can't sign in to Access; the Worker checks their own per-bot token or `BRIDGE_SECRET` first.
5. Set `ACCESS_TEAM_DOMAIN` (e.g. `yourteam.cloudflareaccess.com`) and `ACCESS_AUD` (the application's AUD tag) in `cloudflare.config.ts`, then deploy again. From then on each signed-in email gets its own hub and bots.

### Static preview on Cloudflare Pages

The landing page and `/demo` run entirely in the browser, so they can be hosted for free without the Worker:

```bash
pnpm run build:static
```

This builds into `dist-static/` with no Cloudflare credentials. In Pages, set the build command to `pnpm run build:static` and the output directory to `dist-static`. Its `_redirects` sends `/app` to `/demo`, since the real workbench needs the Worker; Pages serves `index.html` for every other route on its own.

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

`KESTREL_USER` is the email you sign in to Access with, or `demo` when Access is off.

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

The architecture is inspired by [fayazara/coworkers](https://github.com/fayazara/coworkers) by Fayaz Ahmed, released under the MIT License, which served as the blueprint. All code in this repository was written from scratch, except two small components adapted from [elevenlabs/ui](https://github.com/elevenlabs/ui) (MIT, © 2025 Eleven Labs Inc.): the chat's stick-to-bottom `Conversation` (built on StackBlitz's MIT-licensed `use-stick-to-bottom`) and `ShimmeringText`, both in `src/web/components/ui/`. The landing page's structure takes cues from DuskBot; no code, styles, art or copy were reused.

## License

MIT
