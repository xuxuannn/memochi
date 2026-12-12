// Drag-to-reorder maths (pure, tested). Idea borrowed from the sortable lists in
// ezBookkeeping and Cashew; written from scratch for Memochi.

/** Move one item from `from` to `to`, returning a new array. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const out = [...list]
  if (from < 0 || from >= out.length) return out
  const clamped = Math.max(0, Math.min(out.length - 1, to))
  const [it] = out.splice(from, 1)
  out.splice(clamped, 0, it)
  return out
}

/**
 * Where a dragged row lands. `mids` are the vertical centres of every row
 * before the drag started; the dragged row's centre has moved by `dy`.
 */
export function dropIndex(mids: readonly number[], from: number, dy: number): number {
  if (from < 0 || from >= mids.length) return from
  const centre = mids[from] + dy
  let to = from
  if (dy > 0) {
    for (let i = from + 1; i < mids.length; i++) if (centre > mids[i]) to = i
  } else if (dy < 0) {
    for (let i = from - 1; i >= 0; i--) if (centre < mids[i]) to = i
  }
  return to
}

/** New `sort` values for a reordered list; only rows whose value changed are returned. */
export function resort<T extends { sort: number }>(ordered: readonly T[], base = 0): T[] {
  return ordered.flatMap((x, i) => (x.sort === base + i ? [] : [{ ...x, sort: base + i }]))
}
