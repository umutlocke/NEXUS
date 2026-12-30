import { expect, it } from 'vitest'
import {
  applyHunks,
  diffLines,
  inlineParts,
  overlappingHunks,
  revertHunks,
} from '../shared/editor-diff'

it('berechnet präzise Diff-Blöcke und wendet einzelne Blöcke an', () => {
  const before = 'eins\nzwei\ndrei\nvier\nfünf'
  const after = 'eins\nZWEI\ndrei\ndrei-neu\nvier\nsechs'
  const diff = diffLines(before, after)
  expect(
    diff.hunks.map((h) => ({
      old: [h.oldStart, h.oldEnd],
      next: [h.newStart, h.newEnd],
      removed: h.removed,
      added: h.added,
    })),
  ).toEqual([
    { old: [1, 2], next: [1, 2], removed: ['zwei'], added: ['ZWEI'] },
    { old: [3, 3], next: [3, 4], removed: [], added: ['drei-neu'] },
    { old: [4, 5], next: [5, 6], removed: ['fünf'], added: ['sechs'] },
  ])
  expect(diff.added).toBe(3)
  expect(diff.removed).toBe(2)
  // Reverting only the middle hunk keeps the other changes.
  expect(revertHunks(after, diff.hunks, [1])).toBe('eins\nZWEI\ndrei\nvier\nsechs')
  // Applying only the first hunk to the original text changes only that block.
  expect(applyHunks(before, diff.hunks, [0])).toBe('eins\nZWEI\ndrei\nvier\nfünf')
  expect(applyHunks(before, diff.hunks)).toBe(after)
  expect(revertHunks(after, diff.hunks)).toBe(before)
  expect(diffLines('a\r\nb\r\n', 'a\nb\n').hunks).toEqual([])
  expect(diffLines('a\n', 'a\nb\n').truncated).toBe(false)
})

it('markiert überlappende Änderungen und gemeinsame Teile in Zeilen', () => {
  const base = 'a\nb\nc\nd\ne'
  const external = diffLines(base, 'a\nB\nc\nd\ne')
  const draft = diffLines(base, 'a\nb\nC\nd\ne')
  expect(overlappingHunks(external.hunks, draft.hunks)).toEqual([false])
  expect(overlappingHunks(draft.hunks, external.hunks)).toEqual([false])
  const same = diffLines(base, 'a\nB\nc\nd\ne')
  expect(overlappingHunks(external.hunks, same.hunks)).toEqual([true])
  expect(inlineParts('const wert = 1', 'const wert = 2')).toEqual({
    before: [
      { text: 'const wert = ', changed: false },
      { text: '1', changed: true },
    ],
    after: [
      { text: 'const wert = ', changed: false },
      { text: '2', changed: true },
    ],
  })
  expect(inlineParts('gleich', 'gleich')).toEqual({
    before: [{ text: 'gleich', changed: false }],
    after: [{ text: 'gleich', changed: false }],
  })
})

it('begrenzt sehr große Vergleiche kontrolliert', () => {
  const before = Array.from({ length: 3000 }, (_, i) => 'alt' + i).join('\n')
  const after = Array.from({ length: 3000 }, (_, i) => 'neu' + i).join('\n')
  const diff = diffLines(before, after)
  expect(diff.truncated).toBe(true)
  expect(diff.hunks).toHaveLength(1)
  expect(diff.added).toBe(3000)
  expect(diff.removed).toBe(3000)
})
