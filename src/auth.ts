import { DEMO_USER } from "@/shared/protocol"

/**
 * Who is making a request.
 *
 * With `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` set, every request must carry a
 * valid Cloudflare Access JWT (`Cf-Access-Jwt-Assertion`) for that
 * application, and the user id is derived from its email. Without them, the
 * deployment is in dev bypass mode and everyone is the `demo` user.
 */
export class Unauthorized extends Error {}

export interface Identity {
  id: string
  email?: string
  bypass: boolean
}

type AuthEnv = Pick<Env, "ACCESS_TEAM_DOMAIN" | "ACCESS_AUD">

export function accessConfigured(env: AuthEnv) {
  return Boolean(env.ACCESS_TEAM_DOMAIN?.trim() && env.ACCESS_AUD?.trim())
}

export async function identify(request: Request, env: AuthEnv): Promise<Identity> {
  if (!accessConfigured(env)) return { id: DEMO_USER, bypass: true }
  const token =
    request.headers.get("cf-access-jwt-assertion") ??
    cookie(request.headers.get("cookie"), "CF_Authorization")
  if (!token) throw new Unauthorized("Missing Access token")
  const claims = await verifyAccessJwt(token, env.ACCESS_TEAM_DOMAIN.trim(), env.ACCESS_AUD.trim())
  const email = typeof claims.email === "string" ? claims.email.toLowerCase() : undefined
  const subject = email ?? (typeof claims.sub === "string" ? claims.sub : undefined)
  if (!subject) throw new Unauthorized("Token has no subject")
  return { id: await userIdFor(subject), email, bypass: false }
}

/** A stable, URL-safe user id: the first 16 bytes of SHA-256(subject), hex. */
export async function userIdFor(subject: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(subject))
  return [...new Uint8Array(digest).slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("")
}

function cookie(header: string | null, name: string) {
  if (!header) return null
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=")
    if (key === name) return rest.join("=")
  }
  return null
}

// ── JWT (RS256 against the team's JWKS) ─────────────────────────────────

interface Jwk extends JsonWebKey {
  kid?: string
}

const JWKS_TTL_MS = 10 * 60_000
let jwksCache: { domain: string; keys: Jwk[]; at: number } | null = null

async function jwks(domain: string): Promise<Jwk[]> {
  if (jwksCache && jwksCache.domain === domain && Date.now() - jwksCache.at < JWKS_TTL_MS) {
    return jwksCache.keys
  }
  const res = await fetch(`https://${domain}/cdn-cgi/access/certs`)
  if (!res.ok) throw new Unauthorized(`Could not load Access keys (${res.status})`)
  const body = (await res.json()) as { keys?: Jwk[] }
  const keys = body.keys ?? []
  jwksCache = { domain, keys, at: Date.now() }
  return keys
}

function base64UrlDecode(input: string) {
  const pad = input.length % 4 === 0 ? "" : "=".repeat(4 - (input.length % 4))
  const binary = atob(input.replace(/-/g, "+").replace(/_/g, "/") + pad)
  return Uint8Array.from(binary, (c) => c.charCodeAt(0))
}

export async function verifyAccessJwt(token: string, domain: string, aud: string) {
  const parts = token.split(".")
  if (parts.length !== 3) throw new Unauthorized("Malformed token")
  const [h, p, s] = parts
  const header = JSON.parse(new TextDecoder().decode(base64UrlDecode(h))) as { alg?: string; kid?: string }
  if (header.alg !== "RS256") throw new Unauthorized("Unexpected token algorithm")
  const keys = await jwks(domain)
  const jwk = keys.find((k) => k.kid === header.kid)
  if (!jwk) throw new Unauthorized("Unknown signing key")
  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  )
  const ok = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    base64UrlDecode(s),
    new TextEncoder().encode(`${h}.${p}`)
  )
  if (!ok) throw new Unauthorized("Bad signature")
  const claims = JSON.parse(new TextDecoder().decode(base64UrlDecode(p))) as Record<string, unknown>
  const now = Math.floor(Date.now() / 1000)
  if (typeof claims.exp === "number" && claims.exp < now) throw new Unauthorized("Token expired")
  if (typeof claims.nbf === "number" && claims.nbf > now + 60) throw new Unauthorized("Token not yet valid")
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud]
  if (!audiences.includes(aud)) throw new Unauthorized("Wrong audience")
  if (claims.iss !== `https://${domain}`) throw new Unauthorized("Wrong issuer")
  return claims
}

/** Constant-time string comparison for secrets and tokens. */
export function safeEqual(a: string, b: string) {
  const ea = new TextEncoder().encode(a)
  const eb = new TextEncoder().encode(b)
  let diff = ea.length ^ eb.length
  const len = Math.max(ea.length, eb.length)
  for (let i = 0; i < len; i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0)
  return diff === 0
}
