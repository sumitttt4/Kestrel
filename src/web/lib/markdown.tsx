import { Suspense, lazy } from "react"

/**
 * GitHub-flavoured markdown, loaded on demand (it is the largest dependency
 * in the app). Until it arrives, the raw text shows with line breaks kept.
 */
const MarkdownImpl = lazy(() => import("./markdown-impl"))

export function Markdown({ children }: { children: string }) {
  return (
    <Suspense fallback={<p className="whitespace-pre-wrap">{children}</p>}>
      <MarkdownImpl>{children}</MarkdownImpl>
    </Suspense>
  )
}
