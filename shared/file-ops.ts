import { z } from 'zod'

export const fileKind = z.enum(['file', 'folder'])
export type FileKind = z.infer<typeof fileKind>

export const filePath = z.string().min(1).max(2048)
export const fileVersion = z.string().regex(/^[0-9a-f]{64}$/)
export const fileAction = z.enum(['create', 'move', 'copy', 'duplicate', 'delete'])
export type FileAction = z.infer<typeof fileAction>

export const fileListInput = z.strictObject({
  id: z.uuid(),
  path: z.string().max(2048),
})
export type FileListInput = z.infer<typeof fileListInput>

export const fileEntry = z.strictObject({
  name: z.string().min(1).max(255),
  path: z.string().max(2048),
  folder: z.boolean(),
  size: z.number().int().min(0),
  modified: z.number().int().min(0),
  readonly: z.boolean(),
  locked: z.boolean(),
  version: fileVersion,
})
export type FileEntry = z.infer<typeof fileEntry>

export const fileListing = z.strictObject({
  path: z.string(),
  writable: z.boolean(),
  entries: z.array(fileEntry),
  truncated: z.boolean(),
})
export type FileListing = z.infer<typeof fileListing>

const uniquePaths = z
  .array(filePath)
  .min(1)
  .max(100)
  .refine((items) => new Set(items).size === items.length, 'Doppelte Pfade.')

export const filePreviewInput = z.discriminatedUnion('action', [
  z.strictObject({ id: z.uuid(), action: z.literal('create'), path: filePath, kind: fileKind }),
  z.strictObject({ id: z.uuid(), action: z.literal('move'), from: filePath, to: filePath }),
  z.strictObject({ id: z.uuid(), action: z.literal('copy'), from: filePath, to: filePath }),
  z.strictObject({ id: z.uuid(), action: z.literal('duplicate'), path: filePath }),
  z.strictObject({ id: z.uuid(), action: z.literal('delete'), paths: uniquePaths }),
])
export type FilePreviewInput = z.infer<typeof filePreviewInput>

export const filePreviewItem = z.strictObject({
  path: z.string().min(1),
  target: z.string().optional(),
  kind: fileKind,
  action: fileAction,
  size: z.number().int().min(0),
  locked: z.boolean(),
  exists: z.boolean(),
})
export type FilePreviewItem = z.infer<typeof filePreviewItem>

export const filePreview = z.strictObject({
  action: fileAction,
  token: fileVersion,
  items: z.array(filePreviewItem),
  totalFiles: z.number().int().min(0),
  totalBytes: z.number().int().min(0),
  warnings: z.array(z.string()),
  blocked: z.boolean(),
  reason: z.string(),
  requiresConfirm: z.boolean(),
})
export type FilePreview = z.infer<typeof filePreview>

export const fileCreateInput = z.strictObject({
  id: z.uuid(),
  path: filePath,
  kind: fileKind,
})
export type FileCreateInput = z.infer<typeof fileCreateInput>

export const fileMoveInput = z.strictObject({
  id: z.uuid(),
  from: filePath,
  to: filePath,
  expected: fileVersion.optional(),
  previewToken: fileVersion.optional(),
})
export type FileMoveInput = z.infer<typeof fileMoveInput>

export const fileCopyInput = fileMoveInput
export type FileCopyInput = z.infer<typeof fileCopyInput>

export const fileDuplicateInput = z.strictObject({
  id: z.uuid(),
  path: filePath,
  expected: fileVersion.optional(),
  previewToken: fileVersion.optional(),
})
export type FileDuplicateInput = z.infer<typeof fileDuplicateInput>

export const fileDeleteExpectation = z.strictObject({
  path: filePath,
  version: fileVersion,
})
export type FileDeleteExpectation = z.infer<typeof fileDeleteExpectation>

export const fileDeleteInput = z.strictObject({
  id: z.uuid(),
  paths: uniquePaths,
  expected: z.array(fileDeleteExpectation).max(100).optional(),
  previewToken: fileVersion,
  confirmed: z.literal(true),
})
export type FileDeleteInput = z.infer<typeof fileDeleteInput>

export const fileUndoInput = z.strictObject({ id: z.uuid(), opId: z.uuid() })
export type FileUndoInput = z.infer<typeof fileUndoInput>
export const fileHistoryInput = z.strictObject({ id: z.uuid() })
export type FileHistoryInput = z.infer<typeof fileHistoryInput>
export const fileCancelInput = z.strictObject({ id: z.uuid() })
export type FileCancelInput = z.infer<typeof fileCancelInput>
export const fileRevealInput = z.strictObject({ id: z.uuid(), path: filePath })
export type FileRevealInput = z.infer<typeof fileRevealInput>

export const fileOpRecord = z.strictObject({
  id: z.uuid(),
  action: fileAction,
  time: z.number().int().min(0),
  paths: z.array(z.string()),
  target: z.string().optional(),
  undone: z.boolean(),
  label: z.string(),
  restore: z.boolean(),
})
export type FileOpRecord = z.infer<typeof fileOpRecord>
export const fileJournal = z.array(fileOpRecord)

export const fileOperationResult = z.strictObject({
  opId: z.uuid(),
  action: fileAction,
  paths: z.array(z.string()),
  target: z.string().optional(),
  message: z.string(),
})
export type FileOperationResult = z.infer<typeof fileOperationResult>

export interface FileOpsApi {
  fileList(input: FileListInput): Promise<FileListing>
  previewFileOperation(input: FilePreviewInput): Promise<FilePreview>
  createEntry(input: FileCreateInput): Promise<FileOperationResult>
  moveEntry(input: FileMoveInput): Promise<FileOperationResult>
  copyEntry(input: FileCopyInput): Promise<FileOperationResult>
  duplicateEntry(input: FileDuplicateInput): Promise<FileOperationResult>
  deleteEntries(input: FileDeleteInput): Promise<FileOperationResult>
  undoFileOperation(input: FileUndoInput): Promise<FileOperationResult>
  fileHistory(input: FileHistoryInput): Promise<FileOpRecord[]>
  cancelFileOperation(input: FileCancelInput): Promise<void>
  revealEntry(input: FileRevealInput): Promise<void>
}

declare module './api' {
  interface Bridge extends FileOpsApi {}
}
