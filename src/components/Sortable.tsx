// A list you can reorder by dragging the ≡ handle (touch or mouse), and a
// long-press helper that switches a page into sort mode — the same pattern
// ezBookkeeping (long-press → sort mode → ✓) and Cashew use. Written for Memochi.
import { useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { dropIndex, moveItem } from '../lib/reorder'

export const IconHandle = () => (
  <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden>
    <path d="M5 8h14M5 12h14M5 16h14" />
  </svg>
)

interface Props<T> {
  items: T[]
  keyOf: (t: T) => string
  label: (t: T) => string
  render: (t: T) => ReactNode
  onReorder: (ordered: T[]) => void
}

export function SortableList<T>({ items, keyOf, label, render, onReorder }: Props<T>) {
  const rows = useRef<(HTMLDivElement | null)[]>([])
  const drag = useRef<{ from: number; startY: number; mids: number[]; height: number } | null>(null)
  const [state, setState] = useState<{ from: number; dy: number; to: number; height: number } | null>(null)

  function down(e: RPointerEvent, i: number) {
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    const rects = rows.current.slice(0, items.length).map((r) => r?.getBoundingClientRect())
    const mids = rects.map((r) => (r ? r.top + r.height / 2 : 0))
    const height = rects[i]?.height ?? 0
    drag.current = { from: i, startY: e.clientY, mids, height }
    setState({ from: i, dy: 0, to: i, height })
    navigator.vibrate?.(8)
  }
  function move(e: RPointerEvent) {
    const d = drag.current
    if (!d) return
    const dy = e.clientY - d.startY
    setState({ from: d.from, dy, to: dropIndex(d.mids, d.from, dy), height: d.height })
  }
  function up() {
    const d = drag.current
    drag.current = null
    if (d && state && state.to !== d.from) onReorder(moveItem(items, d.from, state.to))
    setState(null)
  }
  function nudge(i: number, dir: -1 | 1) {
    if (items[i + dir]) onReorder(moveItem(items, i, i + dir))
  }

  return (
    <div className="sortable">
      {items.map((it, i) => {
        let shift = 0
        if (state) {
          if (i === state.from) shift = state.dy
          else if (state.from < i && i <= state.to) shift = -state.height
          else if (state.to <= i && i < state.from) shift = state.height
        }
        const dragging = state?.from === i
        return (
          <div
            key={keyOf(it)}
            ref={(el) => { rows.current[i] = el }}
            className={`sortable-row${dragging ? ' dragging' : ''}`}
            style={{ transform: shift ? `translateY(${shift}px)` : undefined, transition: dragging || !state ? 'none' : 'transform 160ms ease' }}
          >
            <div className="grow" style={{ minWidth: 0 }}>{render(it)}</div>
            <button
              type="button"
              className="drag-handle"
              aria-label={`拖动调整 ${label(it)} 的顺序`}
              onPointerDown={(e) => down(e, i)}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp') { e.preventDefault(); nudge(i, -1) }
                if (e.key === 'ArrowDown') { e.preventDefault(); nudge(i, 1) }
              }}
            >
              <IconHandle />
            </button>
          </div>
        )
      })}
    </div>
  )
}

/** Press and hold for ~0.5s (without moving) to call `fn`. Spread the result onto an element. */
export function useLongPress(fn: () => void, ms = 480) {
  const t = useRef<number | null>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  const fired = useRef(false)
  const clear = () => { if (t.current) window.clearTimeout(t.current); t.current = null }
  return {
    onPointerDown: (e: RPointerEvent) => {
      fired.current = false
      start.current = { x: e.clientX, y: e.clientY }
      clear()
      t.current = window.setTimeout(() => { fired.current = true; navigator.vibrate?.(10); fn() }, ms)
    },
    onPointerMove: (e: RPointerEvent) => {
      if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 8) clear()
    },
    onPointerUp: clear,
    onPointerLeave: clear,
    onPointerCancel: clear,
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
    /** true right after a long-press fired, so the click that follows can be ignored */
    wasLongPress: () => fired.current,
  }
}
