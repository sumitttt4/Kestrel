/**
 * Webhook tokens: `<base64url(userId)>.<secret>`. The user id lets the
 * Worker find the bot's Durable Object; the secret is checked by the bot in
 * constant time. Pure, shared by the Worker and BotAgent.
 */
const USER_ID = /^[\w-]{1,64}$/

export function encodeHookToken(userId: string, secret: string) {
  const b64 = btoa(userId).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
  return `${b64}.${secret}`
}

export function decodeHookToken(token: string) {
  const dot = token.indexOf(".")
  if (dot <= 0 || dot === token.length - 1) return null
  try {
    const b64 = token.slice(0, dot).replace(/-/g, "+").replace(/_/g, "/")
    const userId = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4))
    if (!USER_ID.test(userId)) return null
    return { userId, secret: token.slice(dot + 1) }
  } catch {
    return null
  }
}

/** A 32-byte random secret, hex. */
export function newSecret() {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("")
}

export function hookPath(botId: string, token: string) {
  return `/api/hooks/${encodeURIComponent(botId)}/${encodeURIComponent(token)}`
}
