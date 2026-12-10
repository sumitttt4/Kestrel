// Adapted from Conversation in elevenlabs/ui (MIT, (c) 2025 Eleven Labs Inc.),
// restyled with Kestrel's tokens. Scrolling is `use-stick-to-bottom` (MIT,
// StackBlitz): it follows new and growing content, lets go when the reader
// scrolls up, and offers a button back to the newest step.
import type { ComponentProps } from "react"
import { ArrowDown } from "lucide-react"
import { StickToBottom, useStickToBottomContext } from "use-stick-to-bottom"
import { cx } from "../../lib/ui"

export type ConversationProps = ComponentProps<typeof StickToBottom>

export function Conversation({ className, ...props }: ConversationProps) {
  return <StickToBottom className={cx("relative min-h-0 flex-1", className)} initial="instant" resize="smooth" role="log" {...props} />
}

export type ConversationContentProps = ComponentProps<typeof StickToBottom.Content>

export function ConversationContent(props: ConversationContentProps) {
  return <StickToBottom.Content {...props} />
}

export function ConversationScrollButton({ className }: { className?: string }) {
  const { isAtBottom, scrollToBottom } = useStickToBottomContext()
  if (isAtBottom) return null
  return (
    <button
      type="button"
      aria-label="Jump to the newest step"
      onClick={() => void scrollToBottom()}
      className={cx(
        "absolute bottom-4 left-1/2 inline-flex size-8 -translate-x-1/2 items-center justify-center rounded-full border border-line bg-raised text-ink-2 shadow-lg transition-colors hover:bg-hover hover:text-ink focus-visible:border-line-focus focus-visible:outline-none",
        className,
      )}
    >
      <ArrowDown size={15} />
    </button>
  )
}
