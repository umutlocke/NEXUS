import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { meta, skillId, type Skill } from '../shared/skills'
export function catalog(root: string) {
  const skills: Skill[] = []
  const rejected: string[] = []
  try {
    if (!lstatSync(root).isDirectory()) throw Error()
    for (const dir of readdirSync(root).sort()) {
      try {
        const folder = join(root, dir),
          path = join(folder, 'SKILL.md')
        if (
          !skillId.safeParse(dir).success ||
          !lstatSync(folder).isDirectory() ||
          skills.length >= 100
        )
          throw Error()
        const stat = lstatSync(path)
        if (!stat.isFile() || stat.size > 8192) throw Error()
        const text = new TextDecoder('utf-8', { fatal: true })
          .decode(readFileSync(path))
          .replaceAll('\r\n', '\n')
          .trim()
        const [head, ...lines] = text.split('\n')
        const data = meta.parse(JSON.parse(head))
        const body = lines.join('\n').trim()
        if (
          data.id !== dir ||
          !body ||
          body.length > 4000 ||
          text.includes('\0') ||
          skills.some((s) => s.id === data.id)
        )
          throw Error()
        skills.push({ ...data, body, revision: createHash('sha256').update(text).digest('hex') })
      } catch {
        rejected.push(dir)
      }
    }
  } catch {
    rejected.push('Katalog fehlt')
  }
  return { skills, rejected }
}
