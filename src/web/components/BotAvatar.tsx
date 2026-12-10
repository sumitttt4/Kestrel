import type { BotStatus } from "@/shared/protocol"
import { StatusDot, cx } from "../lib/ui"

/**
 * A small generated robot face for a bot. Its colour, head, eyes, mouth and
 * antenna all come from the bot id, so a bot looks the same everywhere and
 * no two neighbours in the rail are likely to match. Pure SVG, no images.
 */
const TINTS = ["--color-tint-sky", "--color-tint-azure", "--color-tint-teal", "--color-tint-sage", "--color-tint-steel"]

function hash(id: string) {
  let h = 2166136261
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0
  // Final avalanche so ids that differ by a letter still look different.
  h ^= h >>> 16
  h = Math.imul(h, 0x7feb352d) >>> 0
  h ^= h >>> 15
  h = Math.imul(h, 0x846ca68b) >>> 0
  return (h ^ (h >>> 16)) >>> 0
}

export function BotAvatar({ id, size = 28, status, className }: { id: string; size?: number; status?: BotStatus; className?: string }) {
  const h = hash(id)
  const tint = `var(${TINTS[h % TINTS.length]})`
  const head = (h >>> 4) % 3
  const eyes = (h >>> 7) % 4
  const mouth = (h >>> 10) % 3
  const top = (h >>> 13) % 3
  const ink = "var(--color-canvas)"

  return (
    <span className={cx("relative inline-flex shrink-0", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden>
        <rect width="28" height="28" rx="7.5" fill={tint} fillOpacity="0.16" />
        {/* antenna or ears */}
        {top === 1 && (
          <>
            <path d="M14 9V5.6" stroke={tint} strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="14" cy="4.8" r="1.7" fill={tint} />
          </>
        )}
        {top === 2 && (
          <>
            <rect x="4.6" y="13" width="2.4" height="5" rx="1.2" fill={tint} />
            <rect x="21" y="13" width="2.4" height="5" rx="1.2" fill={tint} />
          </>
        )}
        {/* head */}
        {head === 0 && <rect x="7" y="8.5" width="14" height="13" rx="4" fill={tint} />}
        {head === 1 && <circle cx="14" cy="15" r="7.2" fill={tint} />}
        {head === 2 && <rect x="6.5" y="9.5" width="15" height="11.5" rx="5.75" fill={tint} />}
        {/* eyes */}
        {eyes === 0 && (
          <>
            <circle cx="11.2" cy="14.2" r="1.5" fill={ink} />
            <circle cx="16.8" cy="14.2" r="1.5" fill={ink} />
          </>
        )}
        {eyes === 1 && (
          <>
            <rect x="10.2" y="12.4" width="2" height="3.8" rx="1" fill={ink} />
            <rect x="15.8" y="12.4" width="2" height="3.8" rx="1" fill={ink} />
          </>
        )}
        {eyes === 2 && <rect x="9.4" y="12.8" width="9.2" height="2.8" rx="1.4" fill={ink} />}
        {eyes === 3 && (
          <>
            <circle cx="11.2" cy="14.2" r="1.6" fill={ink} />
            <path d="M15.4 14.3h2.8" stroke={ink} strokeWidth="1.6" strokeLinecap="round" />
          </>
        )}
        {/* mouth */}
        {mouth === 1 && <path d="M12.4 18.2h3.2" stroke={ink} strokeWidth="1.4" strokeLinecap="round" />}
        {mouth === 2 && <path d="M11.8 17.6q2.2 1.8 4.4 0" stroke={ink} strokeWidth="1.4" strokeLinecap="round" fill="none" />}
      </svg>
      {status && (
        <span className="absolute -right-[3px] -bottom-[3px] flex rounded-full ring-2 ring-canvas">
          <StatusDot status={status} />
        </span>
      )}
    </span>
  )
}
