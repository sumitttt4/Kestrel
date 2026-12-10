import { useMemo } from "react"
import { Shuffle } from "lucide-react"
import { BOT_SHAPE_COUNT, normalizeLook } from "@/shared/protocol"
import type { BotLook, BotStatus } from "@/shared/protocol"
import { StatusDot, cx } from "../lib/ui"

/**
 * Pixel bots. Each avatar is a 16×16 sprite: one of twelve bodies, coloured
 * from a single hue anywhere on the colour wheel, with a small face. A bot
 * can choose its look; without one it gets a stable look from its id.
 * Drawn as SVG rects, so it stays crisp at every size.
 */

// Grids: "#" body, "a" light accent (antenna tips), "l" leaf, "k" dark detail
// (feet, legs), "." empty. Each body has a face anchor: eye row and centre.
const SHAPES: { name: string; grid: string; eye: number; cx: number }[] = [
  {
    name: "Blob",
    eye: 8,
    cx: 8,
    grid: `
................
................
................
.....######.....
...##########...
..############..
..############..
.##############.
.##############.
.##############.
.##############.
.##############.
..############..
..############..
...##########...
.....######.....`,
  },
  {
    name: "Bot",
    eye: 8,
    cx: 8,
    grid: `
.......aa.......
.......aa.......
........#.......
........#.......
..############..
..############..
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
..############..
..############..
...kk.....kk....
...kk.....kk....`,
  },
  {
    name: "Drop",
    eye: 10,
    cx: 8,
    grid: `
.......##.......
.......##.......
......####......
.....######.....
.....######.....
....########....
...##########...
..############..
..############..
.##############.
.##############.
.##############.
.##############.
..############..
...##########...
.....######.....`,
  },
  {
    name: "Ghost",
    eye: 7,
    cx: 8,
    grid: `
................
.....######.....
...##########...
..############..
..############..
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
.###.####.####..
.##...##...##...`,
  },
  {
    name: "Cloud",
    eye: 10,
    cx: 8,
    grid: `
................
................
................
................
......####......
....########....
...##########...
..############..
.##############.
################
################
################
################
.##############.
..############..
................`,
  },
  {
    name: "Cat",
    eye: 8,
    cx: 8,
    grid: `
................
.##..........##.
.###........###.
.####......####.
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
..############..
...##########...
................`,
  },
  {
    name: "Sprout",
    eye: 9,
    cx: 8,
    grid: `
...lll....lll...
..lllll..lllll..
...llll..llll...
......l..l......
.......ll.......
..############..
..############..
...##########...
...##########...
...##########...
...##########...
...##########...
....########....
....########....
.....######.....
................`,
  },
  {
    name: "Case",
    eye: 8,
    cx: 8,
    grid: `
................
.....kkkkkk.....
.....k....k.....
..############..
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
..############..
................`,
  },
  {
    name: "Bird",
    eye: 6,
    cx: 7,
    grid: `
................
.....######.....
...##########...
..############..
..############..
.##############.
##############aa
##############a.
.##############.
###############.
.##############.
..############..
...##########...
.....######.....
.....k....k.....
....kk....kk....`,
  },
  {
    name: "Shield",
    eye: 6,
    cx: 8,
    grid: `
................
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
..############..
..############..
...##########...
....########....
.....######.....
.......##.......`,
  },
  {
    name: "Pebble",
    eye: 7,
    cx: 8,
    grid: `
................
................
.....######.....
...##########...
..############..
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
..############..
...##########...
.....######.....
................
................`,
  },
  {
    name: "Screen",
    eye: 8,
    cx: 8,
    grid: `
.....a....a.....
......a..a......
.......aa.......
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
.##############.
..############..
..kk........kk..
..kk........kk..`,
  },
]

export const SHAPE_NAMES = SHAPES.map((s) => s.name)
if (SHAPES.length !== BOT_SHAPE_COUNT) throw new Error("BOT_SHAPE_COUNT is out of step with the sprites")

type Tone = "line" | "shade" | "hi" | "body" | "acc" | "leaf" | "leafLine" | "dark" | "ink" | "blush"
type Run = { x: number; y: number; w: number; tone: Tone }

/** Pixel tones for a body and mouth. Colour is applied later, from the hue. */
function paint(shape: number, mouth: number): Run[] {
  const { grid, eye, cx } = SHAPES[shape]
  const rows = grid.trim().split("\n")
  const at = (x: number, y: number) => (x >= 0 && x < 16 && y >= 0 && y < 16 ? rows[y][x] : ".")
  const tone: (Tone | null)[][] = rows.map(() => Array(16).fill(null))

  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const c = at(x, y)
      if (c === ".") continue
      if (c === "a") tone[y][x] = "acc"
      else if (c === "k") tone[y][x] = "dark"
      else if (c === "l") tone[y][x] = [at(x + 1, y), at(x - 1, y), at(x, y + 1), at(x, y - 1)].some((n) => n !== "l") ? "leafLine" : "leaf"
      else {
        const edge = [at(x + 1, y), at(x - 1, y), at(x, y + 1), at(x, y - 1)].some((n) => n !== "#")
        if (edge) tone[y][x] = "line"
        else if (at(x, y + 1) !== "#" || (y > 8 && at(x, y + 2) !== "#")) tone[y][x] = "shade"
        else if ((at(x, y - 2) !== "#" || at(x, y - 1) !== "#") && x < cx) tone[y][x] = "hi"
        else tone[y][x] = "body"
      }
    }
  }

  // Face: two eyes, cheeks, mouth.
  for (const ex of [cx - 3, cx + 2]) {
    tone[eye][ex] = "ink"
    tone[eye + 1][ex] = "ink"
  }
  for (const bx of [cx - 5, cx + 4]) {
    if (at(bx, eye + 2) === "#" && at(bx + 1, eye + 2) === "#") {
      tone[eye + 2][bx] = "blush"
      tone[eye + 2][bx + 1] = "blush"
    }
  }
  const m: [number, number][] =
    mouth === 1
      ? [[cx - 2, eye + 2], [cx - 1, eye + 3], [cx, eye + 3], [cx + 1, eye + 2]]
      : mouth === 2
        ? [[cx - 1, eye + 2], [cx, eye + 2], [cx - 1, eye + 3], [cx, eye + 3]]
        : [[cx - 1, eye + 2], [cx, eye + 2]]
  for (const [x, y] of m) if (y < 16 && at(x, y) === "#") tone[y][x] = "ink"

  // Merge each row into runs of one tone: far fewer rects to draw.
  const runs: Run[] = []
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; ) {
      const t = tone[y][x]
      if (!t) {
        x++
        continue
      }
      let w = 1
      while (x + w < 16 && tone[y][x + w] === t) w++
      runs.push({ x, y, w, tone: t })
      x += w
    }
  }
  return runs
}

const cache = new Map<string, Run[]>()
function runsFor(shape: number, mouth: number) {
  const key = `${shape}:${mouth}`
  let r = cache.get(key)
  if (!r) cache.set(key, (r = paint(shape, mouth)))
  return r
}

function colours(hue: number): Record<Tone, string> {
  return {
    body: `hsl(${hue} 70% 58%)`,
    hi: `hsl(${hue} 88% 76%)`,
    shade: `hsl(${hue} 58% 45%)`,
    line: `hsl(${hue} 48% 20%)`,
    acc: `hsl(${hue} 95% 84%)`,
    dark: `hsl(${hue} 30% 22%)`,
    leaf: "hsl(132 52% 56%)",
    leafLine: "hsl(132 48% 24%)",
    ink: "#0e1226",
    blush: "hsl(345 90% 80%)",
  }
}

function hash(id: string) {
  let h = 2166136261
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0
  h ^= h >>> 16
  h = Math.imul(h, 0x7feb352d) >>> 0
  h ^= h >>> 15
  h = Math.imul(h, 0x846ca68b) >>> 0
  return (h ^ (h >>> 16)) >>> 0
}

/** The look a bot shows: its chosen one, or a stable one from its id. */
export function lookFor(id: string, look?: BotLook): BotLook {
  const chosen = normalizeLook(look)
  if (chosen) return chosen
  const h = hash(id)
  return { shape: h % BOT_SHAPE_COUNT, hue: (h >>> 8) % 360 }
}

/** A random look, for the shuffle button and new bots. */
export function randomLook(): BotLook {
  return { shape: Math.floor(Math.random() * BOT_SHAPE_COUNT), hue: Math.floor(Math.random() * 360) }
}

export function PixelBot({ look, mouth = 0, size, className }: { look: BotLook; mouth?: number; size: number; className?: string }) {
  const runs = runsFor(look.shape, mouth)
  const c = colours(look.hue)
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden className={className}>
      {runs.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={c[r.tone]} />
      ))}
    </svg>
  )
}

export function BotAvatar({
  id,
  look,
  size = 28,
  status,
  tile = true,
  className,
}: {
  id: string
  look?: BotLook
  size?: number
  status?: BotStatus
  /** A faint tile in the bot's colour behind the sprite. */
  tile?: boolean
  className?: string
}) {
  const l = lookFor(id, look)
  const mouth = hash(id) % 3
  return (
    <span
      className={cx("relative inline-flex shrink-0 items-center justify-center rounded-[28%]", className)}
      style={{ width: size, height: size, background: tile ? `hsl(${l.hue} 60% 55% / 0.16)` : undefined }}
    >
      <PixelBot look={l} mouth={mouth} size={Math.round(size * (tile ? 0.8 : 1))} />
      {status && (
        <span className="absolute -right-[3px] -bottom-[3px] flex rounded-full ring-2 ring-canvas">
          <StatusDot status={status} />
        </span>
      )}
    </span>
  )
}

const WHEEL = Array.from({ length: 24 }, (_, i) => i * 15)

/** Pick a body and a colour. The colours sit on a wheel around the preview. */
export function BotLookPicker({ value, onChange, size = "md" }: { value: BotLook; onChange: (look: BotLook) => void; size?: "sm" | "md" }) {
  const ring = size === "sm" ? 132 : 168
  const dot = size === "sm" ? 14 : 16
  const r = ring / 2 - dot / 2 - 2
  const swatches = useMemo(() => WHEEL.map((hue, i) => ({ hue, a: (i / WHEEL.length) * Math.PI * 2 - Math.PI / 2 })), [])
  return (
    <div className="flex flex-wrap items-center gap-5">
      <div className="relative shrink-0" style={{ width: ring, height: ring }} role="radiogroup" aria-label="Colour">
        {swatches.map(({ hue, a }) => {
          const on = Math.abs(value.hue - hue) < 8 || Math.abs(value.hue - hue) > 352
          return (
            <button
              key={hue}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={`Hue ${hue}`}
              onClick={() => onChange({ ...value, hue })}
              className={cx("absolute rounded-full transition-transform duration-150 hover:scale-125", on && "scale-125 ring-2 ring-ink ring-offset-2 ring-offset-panel")}
              style={{ width: dot, height: dot, left: ring / 2 + Math.cos(a) * r - dot / 2, top: ring / 2 + Math.sin(a) * r - dot / 2, background: `hsl(${hue} 70% 58%)` }}
            />
          )
        })}
        <div className="absolute inset-0 m-auto flex items-center justify-center" style={{ width: ring * 0.5, height: ring * 0.5 }}>
          <PixelBot look={value} size={Math.round(ring * 0.42)} />
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-2 flex items-center justify-between text-[12px] text-ink-2">
          <span>{SHAPE_NAMES[value.shape]}</span>
          <button type="button" onClick={() => onChange(randomLook())} className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-muted hover:bg-hover hover:text-ink">
            <Shuffle size={12} /> Shuffle
          </button>
        </div>
        <div className="grid grid-cols-6 gap-1" role="radiogroup" aria-label="Body">
          {SHAPES.map((s, i) => (
            <button
              key={s.name}
              type="button"
              role="radio"
              aria-checked={value.shape === i}
              title={s.name}
              onClick={() => onChange({ ...value, shape: i })}
              className={cx("flex aspect-square items-center justify-center rounded-lg border", value.shape === i ? "border-line-focus bg-raised" : "border-transparent hover:bg-hover")}
            >
              <PixelBot look={{ shape: i, hue: value.hue }} size={size === "sm" ? 20 : 24} />
            </button>
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={359}
          value={value.hue}
          aria-label="Exact hue"
          onChange={(e) => onChange({ ...value, hue: Number(e.target.value) })}
          className="mt-3 h-1.5 w-full cursor-pointer appearance-none rounded-full"
          style={{ background: `linear-gradient(to right, ${Array.from({ length: 13 }, (_, i) => `hsl(${i * 30} 70% 58%)`).join(",")})` }}
        />
      </div>
    </div>
  )
}
