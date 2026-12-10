/** A simple geometric bird in flight: two strokes. */
export function KestrelMark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect width="24" height="24" rx="6" fill="#EDEDED" />
      <path d="M5 13.5 10.5 9l2 3 6.5-4.5-4.5 8-2.5-3L5 13.5Z" fill="#0A0A0A" />
    </svg>
  )
}
