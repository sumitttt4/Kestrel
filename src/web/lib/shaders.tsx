import { Suspense, lazy } from "react"
import type { ComponentProps } from "react"
import type * as Impl from "./shaders-impl"

/**
 * Paper shaders are pure decoration, so their WebGL runtime loads on its own
 * after first paint and never blocks the page.
 */
const GrainImpl = lazy(() => import("./shaders-impl").then((m) => ({ default: m.Grain })))
const DotsImpl = lazy(() => import("./shaders-impl").then((m) => ({ default: m.Dots })))

export function Grain(props: ComponentProps<typeof Impl.Grain>) {
  return (
    <Suspense fallback={null}>
      <GrainImpl {...props} />
    </Suspense>
  )
}

export function Dots(props: ComponentProps<typeof Impl.Dots>) {
  return (
    <Suspense fallback={null}>
      <DotsImpl {...props} />
    </Suspense>
  )
}
