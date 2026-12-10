# Kestrel: rules for coding sessions

Kestrel is a clean-room, open-source V1 of a browser-native **Visual Workbench
for autonomous AI teammates** on Cloudflare Workers. Read this file before writing code.

## Resuming work
Run `git status` and `git log --oneline`, and look at the files that exist,
then continue from the first milestone that is not done (see "Milestones").

## Reference repos (read-only, git-ignored in `_refs/`)
Re-clone if missing: `git clone --depth 1 <url> _refs/<name>`.

| Repo | License | Use |
|---|---|---|
| `fayazara/coworkers` → `_refs/coworkers` | MIT | Architecture blueprint. You may adapt small patterns, and credit it in README. |
| `DuskBotAI/duskbot` → `_refs/duskbot` | PolyForm **Noncommercial** | Concepts only: CLI subscription bridging, landing-page *structure and tone*. **Never copy its code, CSS, art, fonts or copy text.** |
| `sarthakguptadev/AppuBot` → `_refs/appubot` | Apache-2.0 + trademark terms | Concepts only: Windows/Mac/Linux CLI spawning (PATHEXT, `.cmd` shims, `windowsHide`). |
| `multica-ai/multica` → `_refs/multica` | Apache-2.0 + conditions | UX concept only: a shared cross-agent task board. |

**Clean-room rule:** write all code from scratch. Do NOT bring over Kumo UI,
TanStack Start, inbound email, Web Push, PWA, Linux containers, `AppLive`,
OAuth/MCP server, or the installer.
Exception: components adapted from `elevenlabs/ui` (MIT, clone to `_refs/elevenlabs-ui`)
live in `src/web/components/ui/`, restyled onto our tokens, with a credit header.
Use them where they fit (chat scroll, working indicator); skip the audio/voice ones.
Also `FluidOrb` from Rare UI (`swamimalode07/rare-ui`, clone to `_refs/rare-ui`): MIT +
Commons Clause + Attribution. Keep its licence header in the file and the visible
rareui.com credit in the landing footer and README; never sell or redistribute it alone.
When a new UI component is needed, look in these libraries first and adapt it onto our
tokens rather than writing one from scratch; check each component's licence first.

## Verified stack (from `_refs/coworkers/pnpm-lock.yaml`, Dec 2026)
| Package | Version |
|---|---|
| `agents` | `^0.30.0` (`Agent`, `callable`, `getAgentByName`, `routeAgentRequest`; `agents/react` → `useAgent`; `agents/vite` plugin; `agents/models/ai-sdk` → `createAI`) |
| `@cloudflare/think` | `^0.21.0` (`Think` base class; `@cloudflare/think/tools/browser` → `createBrowserRuntime`) |
| `@cloudflare/computer` | `~0.8.0` (`Workspace`, `WorkspaceServiceProxy`; backends `worker-shell`, `worker-javascript`; `tools/ai-sdk` → `createAITools`) |
| `@cloudflare/shell` | `^0.4.3` (peer of computer) |
| `ai` | `^7.0.150`, `zod` `^4.6.5` |
| `@cloudflare/vite-plugin` | `2.0.0-beta.sha-ad79608dd` |
| `cf` (CLI, devDep) | `1.0.0-beta.6`. It replaces wrangler. **No `wrangler.jsonc`.** |
| `vite` `^8.3.1`, `@vitejs/plugin-react` `^6.1.1`, `react` `^19.3.0`, `tailwindcss` + `@tailwindcss/vite` `^4.3.3`, `typescript` `^7.0.2`, `vitest` `^5.0.3` |

Coworkers' `cf` patch is only for containers. We have no containers, so we don't need it.
`workers-ai-provider` is deprecated: use `createAI` from `agents/models/ai-sdk`.

## Things that will bite you
- `agents()` from `agents/vite` **must** be in `vite.config.ts` (it transforms the `@callable()` decorators).
- `@callable()` = callable from the browser over WebSocket. Plain public methods = DO RPC only (hub ↔ bot). Never mark bot-internal methods `@callable()`.
- Agent `state` is broadcast to every connected browser. **Never put secrets in state.**
- Never add the `experimental` compat flag: deploys fail with error 10021. Flags: `nodejs_compat`, `durable_object_io_tasks_prevent_eviction`.
- `AI` and `BROWSER` bindings are remote-only: `cf dev` needs `npx cf auth login`.
- `cloudflare:workers` is server-only. Never import it from `src/web/**`.
- Bindings are declared in `cloudflare.config.ts` with `bindings.*()` from `cf/config`. DOs use `exports.durableObject({ storage: "sqlite" })`.
- Use `pnpm run deploy`, not `pnpm deploy`.
- The preview SDKs move fast. Read the `.d.ts` in `node_modules` before using an API you haven't checked. Docs: `https://developers.cloudflare.com/agents/llms.txt`.

## Architecture
One Worker (`src/server.ts`) serves the SPA, `/agents/*` WebSockets, `/api/hooks/:botId/:token`, and `/api/bridge`.
- `UserHub` (`Agent`, 1 per user, instance = userId): bot roster, Mission Board cards, installed skills, bridge online state.
- `BotAgent` (`Think`, 1 per bot, instance = `<userId>:<botId>`): think loop, `/workspace`, permissions, approvals, routines, browser.
- Auth: Cloudflare Access JWT when `ACCESS_TEAM_DOMAIN`+`ACCESS_AUD` are set. Otherwise dev bypass as user `demo`. A user may reach only their own hub and their own `userId:*` bots.
- Models: AI Gateway via `createAI({ binding: env.AI, gateway })`. `MODEL`, `BACKGROUND_MODEL` (routines + webhook gatekeeper `IGNORE`/`WAKE`), `FALLBACK_MODEL` (Workers AI `@cf/...` retry).
- Browser: Quick Actions through `env.BROWSER.quickAction(...)`, Kitesurf first and Chromium as fallback. One persistent Chromium session per bot (`session: { mode: "reuse" }`). Live View: `browser.connector.liveView({ mode: "tab" })`. Takeover: a `needsApproval: true` tool whose approval is "I'm done".
- Permissions: rules `allow | ask_first | block`. `ask_first` → the tool's `needsApproval`. `block` → `beforeToolCall` returns `{ action: "block", reason }`. The loop guard also runs in `beforeToolCall`.
- Skills: read-only and commit-pinned. Parse GitHub URLs, `npx skills add ...` and `/.well-known/agent-skills/index.json`. **Never execute skill scripts.**
- Bridge (`packages/bridge`): an outbound authenticated WS to `/api/bridge` using `BRIDGE_SECRET`. It spawns local `claude`/`codex`/`gemini` CLIs (Windows-safe) in an isolated temp dir and streams the chunks back. The cloud model is the fallback when the bridge is offline.
- `src/shared/protocol.ts` is the single source of truth for every wire type.
- Screens read `useHub()` / `useBot()` from `lib/hub-context` and `lib/bot-context` only. `/app` fills them from the live WebSockets (`lib/hub.tsx`, `lib/bot.tsx`); the public `/demo` fills them from an in-memory store (`src/web/demo/`). Screens must never import `agents/react` or call `fetch` directly, and links use `useBase()` so they work under both `/app` and `/demo`.
- `/docs` (`components/Docs.tsx`) is the self-hosting guide: static content only, shared nav and copy blocks in `components/Site.tsx`. Keep it in step with README's "Run it" section.

## Design system (strict)
- **Dark mode only.** Canvas `#0A0A0A`, panels `#0F0F0F`, raised `#161616`, text `#EDEDED` / `#A3A3A3` / muted `#7A7A7A`, borders `1px #242424`. Greys stay neutral. All colours are tokens in `src/web/styles.css` (`@theme`). Don't hard-code hex in components.
- **Brand colour is blue** (`accent` `#3466E8`, `accent-text` for blue text on dark, `on-accent` white). Use it for the logo, primary calls to action, section kickers, the active bot and anything that needs the user. No orange or yellow anywhere. Illustration tints are cool only (`tint-sky/azure/teal/sage/steel`). Bot avatars are the exception: they may take any hue.
- Status dots: idle gray, working emerald, needs approval/login blue (`dot-attention`), scheduled light gray, error red.
- Fonts: **Inter** (UI and body) + **Manrope** (`font-display`, large headlines only) + **JetBrains Mono** (paths, SHAs, code, tool args). No Geist, no DM Sans.
- Surfaces step up canvas → panel → `raised` (cards, bubbles, inputs). Focus borders use `line-focus`, not white.
- **Paper shaders** (`@paper-design/shaders-react`, wrapped in `src/web/lib/shaders.tsx`): minimal, nearly invisible texture only (`Grain` behind hero sections, `Dots` in empty panes). Near-black greys, slow or static, masked to fade out, `pointer-events: none`, still when reduced motion is on.
- **Banned:** big colour gradients (a faint blue Grain wash is fine), glassmorphism (including backdrop blur), neon, emoji in chrome, raw JSON in the conversation stream.
- Logo: `KestrelMark` in `components/Brand.tsx` (a hovering kestrel on a blue tile); `public/favicon.svg` matches it.
- Landing hero and footer are full-bleed `bg-brand` bands with whole halftone engravings from `public/art/`, recoloured into a blue duotone by an SVG filter (`components/Engraving.tsx`; each picture's backdrop maps exactly onto `--color-brand`), joined to the dark page by a dithered `DitherEdge`. Without the files they fall back to centred text.
- Bot avatars: 16×16 pixel bots (`components/BotAvatar.tsx`): 12 bodies × any hue on the colour wheel, drawn as SVG rects. A bot may pick its look (`BotLook` in protocol, set on create and in settings with `BotLookPicker`); without one it gets a stable look from its id. No initials, no uploaded images.
- Icons: `lucide-react`. Resizable 3-pane split. A clear focus shift on `needs_login` (blue ring plus Browser tab).
- Landing-page *inspiration* (structure only) is from duskbot: big tight-tracked lowercase headline, a live product "window" demo under the hero, short sections ("give each bot a job", "bring the AI you already pay for", "how it works", FAQ, closing CTA). Use our own palette and copy.

## Milestones
1. Research + `CLAUDE.md` + plan ✅
2. Core scaffold: package.json, cloudflare.config.ts, vite.config.ts, protocol, server, stub DOs, React shell → `pnpm typecheck` ✅
3. Agent engine + safety: models, guards, bot-agent, user-hub → typecheck + unit tests (guards, permissions) ✅
4. Browser + takeover: browser-tools → typecheck ✅
5. Workbench + Mission Board UI → typecheck + build ✅
6. Skills + webhook gatekeeper → typecheck + parser tests ✅
7. Bridge + README + polish → typecheck, test, build ✅

## Out of scope for V1
Linux containers, inbound email, Web Push, `AppLive` / bot-built apps, mobile PWA.
