import { useEffect, useRef } from "react"
import type { ButtonHTMLAttributes, ReactNode } from "react"
import { X } from "lucide-react"
import { STATUS_LABEL, STATUS_TONE } from "@/shared/protocol"
import type { BotStatus } from "@/shared/protocol"

export function cx(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ")
}

const DOT: Record<(typeof STATUS_TONE)[BotStatus], string> = {
  gray: "bg-dot-idle",
  emerald: "bg-dot-working",
  amber: "bg-dot-attention",
  slate: "bg-dot-scheduled",
  red: "bg-dot-error",
}

/** A small refined status dot. Working bots get a soft pulse ring. */
export function StatusDot({ status, className }: { status: BotStatus; className?: string }) {
  const tone = STATUS_TONE[status]
  return (
    <span className={cx("relative inline-flex size-2 shrink-0", className)} title={STATUS_LABEL[status]}>
      {tone === "emerald" && <span className="absolute inset-0 animate-ping rounded-full bg-dot-working opacity-40" />}
      <span className={cx("relative inline-flex size-2 rounded-full", DOT[tone])} />
      <span className="sr-only">{STATUS_LABEL[status]}</span>
    </span>
  )
}

type Variant = "primary" | "secondary" | "ghost" | "danger"

const VARIANT: Record<Variant, string> = {
  primary: "bg-ink text-canvas hover:bg-ink-hover border border-ink",
  secondary: "bg-panel text-ink border border-line hover:bg-hover",
  ghost: "bg-transparent text-ink-2 border border-transparent hover:bg-hover hover:text-ink",
  danger: "bg-panel text-danger border border-line hover:bg-danger-soft",
}

export function Button({
  variant = "secondary",
  size = "md",
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" }) {
  return (
    <button
      type="button"
      {...rest}
      className={cx(
        "inline-flex items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors duration-150 disabled:pointer-events-none disabled:opacity-40",
        size === "sm" ? "h-7 px-2.5 text-[12.5px]" : "h-8 px-3 text-[13px]",
        VARIANT[variant],
        className
      )}
    >
      {children}
    </button>
  )
}

export function IconButton({
  label,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={cx(
        "inline-flex size-7 items-center justify-center rounded-md text-ink-2 transition-colors duration-150 hover:bg-hover hover:text-ink disabled:opacity-40",
        className
      )}
    >
      {children}
    </button>
  )
}

/** A compact segmented control. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = "md",
  className,
}: {
  value: T
  options: readonly { value: T; label: ReactNode; title?: string }[]
  onChange: (value: T) => void
  size?: "sm" | "md"
  className?: string
}) {
  return (
    <div role="radiogroup" className={cx("inline-flex shrink-0 rounded-md border border-line bg-canvas p-0.5", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cx(
            "rounded-[5px] font-medium whitespace-nowrap transition-all duration-150",
            size === "sm" ? "px-2 py-0.5 text-[12px]" : "px-3 py-1 text-[13px]",
            value === o.value ? "bg-panel text-ink shadow-[0_1px_2px_rgba(0,0,0,0.5)] ring-1 ring-line" : "text-ink-2 hover:text-ink"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx("font-mono text-[12px]", className)}>{children}</span>
}

export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full border border-line bg-panel px-2 py-0.5 text-[11.5px] font-medium text-ink-2", className)}>
      {children}
    </span>
  )
}

export function SectionLabel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("text-[11px] font-medium tracking-[0.04em] text-muted uppercase", className)}>{children}</div>
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-8 py-10 text-center">
      {icon && <div className="mb-3 text-muted">{icon}</div>}
      <div className="text-[13.5px] font-medium text-ink">{title}</div>
      {children && <div className="mt-1 max-w-[30ch] text-[12.5px] text-ink-2">{children}</div>}
    </div>
  )
}

/** A right-side slide-over panel. Esc and the backdrop close it. */
export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  width = 460,
  children,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  subtitle?: ReactNode
  width?: number
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", onKey)
    ref.current?.focus()
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])
  return (
    <div className={cx("fixed inset-0 z-40", open ? "pointer-events-auto" : "pointer-events-none")} aria-hidden={!open} inert={!open}>
      <div
        onClick={onClose}
        className={cx("absolute inset-0 bg-black/60 transition-opacity duration-200", open ? "opacity-100" : "opacity-0")}
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        style={{ width }}
        className={cx(
          "absolute top-0 right-0 flex h-full max-w-full flex-col border-l border-line bg-panel shadow-[-12px_0_32px_-24px_rgba(0,0,0,0.25)] outline-none transition-transform duration-250 ease-[cubic-bezier(0.2,0.8,0.2,1)]",
          open ? "translate-x-0" : "translate-x-full"
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-divider px-5 py-4">
          <div className="min-w-0">
            <div className="truncate text-[15px] font-semibold tracking-[-0.01em]">{title}</div>
            {subtitle && <div className="mt-0.5 text-[12.5px] text-ink-2">{subtitle}</div>}
          </div>
          <IconButton label="Close" onClick={onClose}>
            <X size={16} />
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  )
}

export function TextInput({
  className,
  mono,
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement> & { mono?: boolean }) {
  return (
    <input
      {...rest}
      className={cx(
        "h-8 rounded-md border border-line bg-panel px-2.5 text-[13px] text-ink placeholder:text-muted transition-colors duration-150 outline-none focus:border-ink",
        mono && "font-mono text-[12px]",
        !/(^|\s)w-/.test(className ?? "") && "w-full",
        className
      )}
    />
  )
}

export function TextArea({ className, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...rest}
      className={cx(
        "w-full resize-none rounded-md border border-line bg-panel px-2.5 py-2 text-[13px] text-ink placeholder:text-muted outline-none transition-colors duration-150 focus:border-ink",
        className
      )}
    />
  )
}

