import { z } from 'zod'

export const editorEncoding = z.enum(['utf-8', 'utf-16le', 'utf-16be'])
export const editorEol = z.enum(['lf', 'crlf', 'mixed', 'none'])
export type EditorEncoding = z.infer<typeof editorEncoding>
export type EditorEol = z.infer<typeof editorEol>

export const editorCursor = z.strictObject({
  line: z.int().min(1).max(1_000_000),
  column: z.int().min(1).max(1_000_000),
  offset: z.int().min(0).max(1_000_000).optional(),
})
export type EditorCursor = z.infer<typeof editorCursor>

export const editorPath = z.string().min(1).max(2048)

export const editorDraftInput = z.strictObject({
  project: z.uuid(),
  path: editorPath,
  text: z.string().max(300_000),
  baseVersion: z.string().regex(/^[0-9a-f]{64}$/),
  baseText: z.string().max(300_000),
  baseRaw: z.string().max(300_000),
  cursor: editorCursor,
  encoding: editorEncoding,
  bom: z.boolean(),
  eol: editorEol,
})
export type EditorDraftInput = z.infer<typeof editorDraftInput>

export const editorDraft = editorDraftInput.extend({ updated: z.int().positive() })
export type EditorDraft = z.infer<typeof editorDraft>

export const editorDraftRef = z.strictObject({ project: z.uuid(), path: editorPath })
export type EditorDraftRef = z.infer<typeof editorDraftRef>

export const editorSessionTab = z.strictObject({
  path: editorPath,
  cursor: editorCursor,
  scrollTop: z.number().min(0).max(100_000_000),
})
export type EditorSessionTab = z.infer<typeof editorSessionTab>

export const editorSessionInput = z.strictObject({
  project: z.uuid(),
  tabs: z.array(editorSessionTab).max(50),
  active: editorPath,
  closed: z.array(editorPath).max(20),
})
export type EditorSessionInput = z.infer<typeof editorSessionInput>

export const editorSession = editorSessionInput.extend({ updated: z.int().positive() })
export type EditorSession = z.infer<typeof editorSession>

export interface EditorApi {
  editorDrafts(project: string): Promise<EditorDraft[]>
  saveEditorDraft(input: EditorDraftInput): Promise<EditorDraft>
  removeEditorDraft(input: EditorDraftRef): Promise<void>
  editorSession(project: string): Promise<EditorSession | null>
  saveEditorSession(input: EditorSessionInput): Promise<EditorSession>
}
