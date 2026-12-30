import { normalizeNewlines } from './editor-text'

export type DiffHunk = {
  index: number
  oldStart: number
  oldEnd: number
  newStart: number
  newEnd: number
  removed: string[]
  added: string[]
}

export type DiffResult = {
  hunks: DiffHunk[]
  added: number
  removed: number
  truncated: boolean
}

const maxCells = 4_000_000

export function diffLines(before: string, after: string): DiffResult {
  const a = normalizeNewlines(before).split('\n')
  const b = normalizeNewlines(after).split('\n')
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--
    endB--
  }
  if (start === endA && start === endB) return { hunks: [], added: 0, removed: 0, truncated: false }
  const n = endA - start
  const m = endB - start
  if (n * m > maxCells) {
    const removed = a.slice(start, endA)
    const added = b.slice(start, endB)
    return {
      hunks: [
        {
          index: 0,
          oldStart: start,
          oldEnd: endA,
          newStart: start,
          newEnd: endB,
          removed,
          added,
        },
      ],
      added: added.length,
      removed: removed.length,
      truncated: true,
    }
  }
  const width = m + 1
  const table = new Uint32Array((n + 1) * width)
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i * width + j] =
        a[start + i] === b[start + j]
          ? table[(i + 1) * width + j + 1] + 1
          : Math.max(table[(i + 1) * width + j], table[i * width + j + 1])
    }
  }
  const hunks: DiffHunk[] = []
  let i = 0
  let j = 0
  let opened: {
    oldStart: number
    newStart: number
    removed: string[]
    added: string[]
  } | null = null
  const close = (oldEnd: number, newEnd: number) => {
    if (!opened) return
    hunks.push({
      index: hunks.length,
      oldStart: opened.oldStart,
      oldEnd,
      newStart: opened.newStart,
      newEnd,
      removed: opened.removed,
      added: opened.added,
    })
    opened = null
  }
  while (i < n || j < m) {
    if (i < n && j < m && a[start + i] === b[start + j]) {
      close(start + i, start + j)
      i++
      j++
    } else if (j >= m || (i < n && table[(i + 1) * width + j] >= table[i * width + j + 1])) {
      opened ??= { oldStart: start + i, newStart: start + j, removed: [], added: [] }
      opened.removed.push(a[start + i])
      i++
    } else {
      opened ??= { oldStart: start + i, newStart: start + j, removed: [], added: [] }
      opened.added.push(b[start + j])
      j++
    }
  }
  close(start + n, start + m)
  return {
    hunks,
    added: hunks.reduce((sum, hunk) => sum + hunk.added.length, 0),
    removed: hunks.reduce((sum, hunk) => sum + hunk.removed.length, 0),
    truncated: false,
  }
}

const chosenSet = (choose?: readonly number[]) => (choose ? new Set(choose) : null)

/** Applies selected hunks (before -> after) to the before text. */
export function applyHunks(before: string, hunks: DiffHunk[], choose?: readonly number[]) {
  const picked = chosenSet(choose)
  const lines = normalizeNewlines(before).split('\n')
  const selected = hunks
    .filter((hunk) => !picked || picked.has(hunk.index))
    .sort((x, y) => y.oldStart - x.oldStart)
  for (const hunk of selected)
    lines.splice(hunk.oldStart, hunk.oldEnd - hunk.oldStart, ...hunk.added)
  return lines.join('\n')
}

/** Reverts selected hunks (before -> after) from the after text. */
export function revertHunks(after: string, hunks: DiffHunk[], choose?: readonly number[]) {
  const picked = chosenSet(choose)
  const lines = normalizeNewlines(after).split('\n')
  const selected = hunks
    .filter((hunk) => !picked || picked.has(hunk.index))
    .sort((x, y) => y.newStart - x.newStart)
  for (const hunk of selected)
    lines.splice(hunk.newStart, hunk.newEnd - hunk.newStart, ...hunk.removed)
  return lines.join('\n')
}

/** Splits two changed lines into common and changed pieces for finer highlighting. */
export function inlineParts(before: string, after: string) {
  let prefix = 0
  const limit = Math.min(before.length, after.length)
  while (prefix < limit && before[prefix] === after[prefix]) prefix++
  let suffix = 0
  while (
    suffix < limit - prefix &&
    before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
  )
    suffix++
  return {
    before: [
      { text: before.slice(0, prefix), changed: false },
      { text: before.slice(prefix, before.length - suffix), changed: true },
      { text: before.slice(before.length - suffix), changed: false },
    ].filter((part) => part.text),
    after: [
      { text: after.slice(0, prefix), changed: false },
      { text: after.slice(prefix, after.length - suffix), changed: true },
      { text: after.slice(after.length - suffix), changed: false },
    ].filter((part) => part.text),
  }
}

/** Selects hunks whose old line range overlaps at least one hunk of another edit. */
export function overlappingHunks(hunks: DiffHunk[], others: DiffHunk[]) {
  return hunks.map((hunk) =>
    others.some(
      (other) =>
        hunk.oldStart < other.oldEnd &&
        other.oldStart < hunk.oldEnd &&
        !(
          hunk.oldStart === hunk.oldEnd &&
          other.oldStart === other.oldEnd &&
          hunk.oldStart !== other.oldStart
        ),
    ),
  )
}
