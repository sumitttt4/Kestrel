// Adapted from ShimmeringText in elevenlabs/ui (MIT, (c) 2025 Eleven Labs Inc.).
// Rewritten as a CSS animation on Kestrel's colour tokens (no motion library);
// the keyframes are `.k-shimmer` in styles.css and stop under reduced motion.
import type { CSSProperties } from "react"
import { cx } from "../../lib/ui"

export interface ShimmeringTextProps {
  text: string
  /** Seconds per sweep. */
  duration?: number
  /** Width of the light band, in px per character. */
  spread?: number
  /** CSS colours; default to the muted and primary text tokens. */
  color?: string
  shimmerColor?: string
  className?: string
}

export function ShimmeringText({ text, duration = 2.4, spread = 2, color, shimmerColor, className }: ShimmeringTextProps) {
  const style = {
    "--k-spread": `${Math.max(text.length * spread, 24)}px`,
    "--k-duration": `${duration}s`,
    ...(color && { "--k-base": color }),
    ...(shimmerColor && { "--k-shine": shimmerColor }),
  } as CSSProperties
  return (
    <span className={cx("k-shimmer inline-block", className)} style={style}>
      {text}
    </span>
  )
}
