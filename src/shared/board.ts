import type { MissionCard } from "./protocol"

export const MAX_CARDS = 80

/** Upsert a card, newest first, keeping the board bounded. */
export function upsertCard(board: MissionCard[], card: MissionCard, max = MAX_CARDS) {
  const existing = board.find((c) => c.id === card.id)
  const merged: MissionCard = existing ? { ...existing, ...card, createdAt: existing.createdAt } : card
  const rest = board.filter((c) => c.id !== card.id)
  const next = [merged, ...rest]
  if (next.length <= max) return next
  // Drop the oldest completed cards first, then the oldest of any column.
  const sorted = [...next]
  while (sorted.length > max) {
    let drop = -1
    for (let i = sorted.length - 1; i >= 0; i--) {
      if (sorted[i].column === "completed") {
        drop = i
        break
      }
    }
    sorted.splice(drop === -1 ? sorted.length - 1 : drop, 1)
  }
  return sorted
}
