import { useEffect, useState } from "react"
import { DotGrid, GrainGradient } from "@paper-design/shaders-react"
import { cx } from "./ui"

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
    const on = () => setReduced(mq.matches)
    mq.addEventListener("change", on)
    return () => mq.removeEventListener("change", on)
  }, [])
  return reduced
}

/**
 * A barely-there grain field: near-black greys that drift slowly. It sits
 * behind content as texture, never as a colour statement.
 */
export function Grain({ className, shape = "blob", fade = "bottom" }: { className?: string; shape?: "blob" | "wave" | "corners" | "ripple"; fade?: "bottom" | "edges" | "none" }) {
  const reduced = useReducedMotion()
  const mask =
    fade === "bottom"
      ? "linear-gradient(to bottom, black 0%, black 55%, transparent 100%)"
      : fade === "edges"
        ? "radial-gradient(ellipse at center, black 30%, transparent 75%)"
        : undefined
  return (
    <div aria-hidden className={cx("shader-layer", className)} style={{ maskImage: mask, WebkitMaskImage: mask }}>
      <GrainGradient
        colorBack="#0a0a0a"
        colors={["#1c1c1c", "#141414", "#0e0e0e"]}
        softness={0.9}
        intensity={0.12}
        noise={0.22}
        shape={shape}
        speed={reduced ? 0 : 0.12}
        maxPixelCount={1920 * 1080}
      />
    </div>
  )
}

/** A faint dot lattice for empty panes. Static. */
export function Dots({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cx("shader-layer", className)}
      style={{
        maskImage: "radial-gradient(ellipse at center, black 10%, transparent 70%)",
        WebkitMaskImage: "radial-gradient(ellipse at center, black 10%, transparent 70%)",
      }}
    >
      <DotGrid colorBack="#00000000" colorFill="#262626" colorStroke="#00000000" size={1.2} gapX={22} gapY={22} strokeWidth={0} opacityRange={0.4} maxPixelCount={1280 * 800} />
    </div>
  )
}
