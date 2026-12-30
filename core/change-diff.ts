import type { ChangeHunk } from '../shared/changes'

/** Teilt Text in Zeilen mit ihrem Zeilenende. Ein leerer Text hat keine Zeilen. */
export function splitLines(text: string): string[] {
  return text.match(/[^\n]*\n|[^\n]+$/g) ?? []
}

type Op = { type: 'equal' | 'delete' | 'insert'; line: string }

/** Myers-Diff mit Schutzgrenze. Bei sehr grossen Unterschieden wird ein sicherer Ganzdatei-Block geliefert. */
function diffOps(a: string[], b: string[]): Op[] {
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let end = 0
  while (
    end < a.length - start &&
    end < b.length - start &&
    a[a.length - 1 - end] === b[b.length - 1 - end]
  )
    end++
  const left = a.slice(start, a.length - end)
  const right = b.slice(start, b.length - end)
  const ops: Op[] = a.slice(0, start).map((line): Op => ({ type: 'equal', line }))
  if (left.length || right.length) {
    const v = new Map<number, number>()
    v.set(1, 0)
    const trace: Map<number, number>[] = []
    let limit = 0
    const max = left.length + right.length
    let found = false
    for (let d = 0; d <= max && !found; d++) {
      limit += 2 * d + 1
      if (limit > 2_000_000) throw Error('Diff zu gross.')
      trace.push(new Map(v))
      for (let k = -d; k <= d; k += 2) {
        let x =
          k === -d || (k !== d && (v.get(k - 1) ?? -1) < (v.get(k + 1) ?? -1))
            ? (v.get(k + 1) ?? 0)
            : (v.get(k - 1) ?? 0) + 1
        let y = x - k
        while (x < left.length && y < right.length && left[x] === right[y]) {
          x++
          y++
        }
        v.set(k, x)
        if (x >= left.length && y >= right.length) {
          found = true
          break
        }
      }
    }
    let x = left.length
    let y = right.length
    const back: Op[] = []
    for (let d = trace.length - 1; d >= 0; d--) {
      const snap = trace[d]
      const k = x - y
      const prevK =
        k === -d || (k !== d && (snap.get(k - 1) ?? -1) < (snap.get(k + 1) ?? -1)) ? k + 1 : k - 1
      const prevX = snap.get(prevK) ?? 0
      const prevY = prevX - prevK
      while (x > prevX && y > prevY) {
        back.push({ type: 'equal', line: left[x - 1] })
        x--
        y--
      }
      if (d > 0) {
        if (x === prevX) {
          back.push({ type: 'insert', line: right[y - 1] })
          y--
        } else {
          back.push({ type: 'delete', line: left[x - 1] })
          x--
        }
      }
    }
    back.reverse()
    ops.push(...back)
  }
  ops.push(...a.slice(a.length - end).map((line): Op => ({ type: 'equal', line })))
  return ops
}

function wholeHunk(a: string[], b: string[]): ChangeHunk {
  return {
    index: 0,
    oldStart: 0,
    oldCount: a.length,
    newStart: 0,
    newCount: b.length,
    removed: a,
    added: b,
  }
}

/** Liefert nicht ueberlappende Zeilenbloecke. Jeder Block kann einzeln sicher angewendet werden. */
export function diffLines(original: string, proposed: string): ChangeHunk[] {
  const a = splitLines(original)
  const b = splitLines(proposed)
  let ops: Op[]
  try {
    ops = diffOps(a, b)
  } catch {
    return original === proposed ? [] : [wholeHunk(a, b)]
  }
  const hunks: ChangeHunk[] = []
  let oldPos = 0
  let newPos = 0
  let i = 0
  while (i < ops.length) {
    if (ops[i].type === 'equal') {
      oldPos++
      newPos++
      i++
      continue
    }
    const oldStart = oldPos
    const newStart = newPos
    const removed: string[] = []
    const added: string[] = []
    while (i < ops.length && ops[i].type !== 'equal') {
      if (ops[i].type === 'delete') {
        removed.push(ops[i].line)
        oldPos++
      } else {
        added.push(ops[i].line)
        newPos++
      }
      i++
    }
    hunks.push({
      index: hunks.length,
      oldStart,
      oldCount: removed.length,
      newStart,
      newCount: added.length,
      removed,
      added,
    })
  }
  return hunks
}

/** Wendet die ausgewaehlten Bloecke auf den Originaltext an. null bedeutet alle Bloecke. */
export function applyHunks(
  original: string,
  hunks: ChangeHunk[],
  selected: number[] | null,
): string {
  const base = splitLines(original)
  if (selected === null) {
    // Die Bloecke wurden aus genau diesem Original berechnet.
    const all = new Set(hunks.map((h) => h.index))
    return applySelection(base, hunks, all)
  }
  if (new Set(selected).size !== selected.length) throw Error('Doppelter Änderungsblock.')
  const set = new Set(selected)
  for (const index of set) {
    if (!hunks.some((h) => h.index === index)) throw Error('Unbekannter Änderungsblock.')
  }
  return applySelection(base, hunks, set)
}

function applySelection(base: string[], hunks: ChangeHunk[], selected: Set<number>): string {
  const out: string[] = []
  let cursor = 0
  for (const hunk of hunks) {
    if (!selected.has(hunk.index)) continue
    if (hunk.oldStart < cursor || hunk.oldStart + hunk.oldCount > base.length)
      throw Error('Änderungsblöcke überlappen oder passen nicht zum Original.')
    out.push(...base.slice(cursor, hunk.oldStart), ...hunk.added)
    cursor = hunk.oldStart + hunk.oldCount
  }
  out.push(...base.slice(cursor))
  return out.join('')
}

export function hunkCounts(hunks: ChangeHunk[], selected: number[] | null) {
  const set = selected === null ? null : new Set(selected)
  let added = 0
  let removed = 0
  for (const hunk of hunks) {
    if (set && !set.has(hunk.index)) continue
    added += hunk.newCount
    removed += hunk.oldCount
  }
  return { added, removed }
}
