import { safeExport } from '../shared/secrets'

export function saveText(text: string, filename: string, type: string) {
  try {
    safeExport(text)
  } catch (error) {
    alert((error as Error).message)
    return
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type }))
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
export const saveMarkdown = (text: string, filename: string) =>
  saveText(text, filename, 'text/markdown;charset=utf-8')
