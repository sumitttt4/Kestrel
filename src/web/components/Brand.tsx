/**
 * The Kestrel mark: a kestrel in its hover, wings spread and tail fanned,
 * on a blue tile. Colours come from the theme tokens.
 */
export function KestrelMark({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={className}>
      <rect width="24" height="24" rx="6.5" fill="var(--color-accent)" />
      <path
        transform="translate(12 12.6) scale(1.08) translate(-12 -12.6)"
        d="M12 7.4c.9 0 1.4.8 1.5 1.6 2.2-.9 4.7-1.4 7.4-1.2-1.9 1.2-4.2 2.6-6.6 3.6l.9 6.4L12 16.3l-3.2 1.5.9-6.4C7.3 10.4 5 9 3.1 7.8c2.7-.2 5.2.3 7.4 1.2.1-.8.6-1.6 1.5-1.6Z"
        fill="var(--color-on-accent)"
      />
    </svg>
  )
}

/** Mark plus the lowercase name, as it appears in every header. */
export function Wordmark({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <span className={`flex items-center gap-2 font-display text-[15px] font-bold tracking-[-0.035em] ${className ?? ""}`}>
      <KestrelMark size={size} />
      kestrel
    </span>
  )
}
