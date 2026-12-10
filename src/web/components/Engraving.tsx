import { useEffect, useId, useMemo, useRef, useState } from "react"
import { cx } from "../lib/ui"

/**
 * Full-picture art for the landing page. A halftone engraving on a flat
 * backdrop is recoloured into a blue duotone by an SVG filter, at full
 * resolution: ink becomes navy, paper becomes pale blue, and the backdrop
 * maps exactly onto the section's own blue (`--color-brand`), so the
 * picture has no visible edge. The engraving's own halftone dots are the
 * dither.
 */

type RGB = [number, number, number]

// Keep in step with --color-brand in styles.css.
export const BRAND: RGB = [36, 69, 207]
const NAVY: RGB = [8, 16, 64]
const PALE: RGB = [226, 233, 255]

/** Per-channel lookup tables: 0 → navy, backdrop luma → brand, 1 → pale. */
function tables(sky: number) {
  const n = 256
  const out: [string[], string[], string[]] = [[], [], []]
  for (let i = 0; i < n; i++) {
    const l = i / (n - 1)
    const [a, b, t] = l <= sky ? [NAVY, BRAND, l / sky] : [BRAND, PALE, (l - sky) / (1 - sky)]
    for (let c = 0; c < 3; c++) out[c].push(((a[c] + (b[c] - a[c]) * t) / 255).toFixed(4))
  }
  return out.map((v) => v.join(" "))
}

/** Whether an image exists: null while loading. */
export function useImageAvailable(src: string) {
  const [ok, setOk] = useState<boolean | null>(null)
  useEffect(() => {
    let alive = true
    const img = new Image()
    img.onload = () => alive && setOk(true)
    img.onerror = () => alive && setOk(false)
    img.src = src
    return () => {
      alive = false
    }
  }, [src])
  return ok
}

export function Engraving({
  src,
  alt,
  sky,
  className,
}: {
  src: string
  alt: string
  /** Luminance (Rec. 709, sRGB, 0–1) of the source's flat backdrop. */
  sky: number
  className?: string
}) {
  const id = useId().replace(/:/g, "")
  const [r, g, b] = useMemo(() => tables(sky), [sky])
  return (
    <>
      <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
        <filter id={`duo-${id}`} colorInterpolationFilters="sRGB">
          <feColorMatrix type="saturate" values="0" />
          <feComponentTransfer>
            <feFuncR type="table" tableValues={r} />
            <feFuncG type="table" tableValues={g} />
            <feFuncB type="table" tableValues={b} />
          </feComponentTransfer>
        </filter>
      </svg>
      <img src={src} alt={alt} decoding="async" draggable={false} className={cx("select-none", className)} style={{ filter: `url(#duo-${id})` }} />
    </>
  )
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)

/**
 * A dithered seam between the blue band and the dark page: canvas-coloured
 * squares that thicken toward one edge, in an ordered (Bayer) pattern.
 */
export function DitherEdge({ to = "bottom", cell = 6, className }: { to?: "top" | "bottom"; cell?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const draw = () => {
      const w = Math.ceil(cv.clientWidth / cell)
      const h = Math.ceil(cv.clientHeight / cell)
      if (!w || !h) return
      cv.width = w
      cv.height = h
      const ctx = cv.getContext("2d")!
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = getComputedStyle(cv).getPropertyValue("--color-canvas").trim() || "#0a0a0a"
      for (let y = 0; y < h; y++) {
        const d = to === "bottom" ? (y + 1) / h : 1 - y / h
        for (let x = 0; x < w; x++) if (BAYER4[(y & 3) * 4 + (x & 3)] < d * d) ctx.fillRect(x, y, 1, 1)
      }
    }
    draw()
    const ro = new ResizeObserver(draw)
    ro.observe(cv)
    return () => ro.disconnect()
  }, [to, cell])
  return <canvas ref={ref} aria-hidden className={cx("pointer-events-none block w-full [image-rendering:pixelated]", className)} />
}
