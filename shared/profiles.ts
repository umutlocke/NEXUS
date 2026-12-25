import { z } from 'zod'
import { maxProfiles, profileData, type ProfileData } from './api'

export const maxProfileBytes = 768 * 1024
const format = 'nexus-profiles-1'
const bundle = z.strictObject({
  format: z.literal(format),
  profiles: z
    .array(profileData.extend({ instructions: profileData.shape.instructions.optional() }))
    .min(1)
    .max(maxProfiles),
})
export function profileKey(name: string) {
  return name.trim().normalize('NFC').toLowerCase()
}

export function profileExport(items: ProfileData[], includeHints: boolean) {
  const profiles = items.map(({ name, provider, model, instructions }) => ({
    name,
    provider,
    model,
    ...(includeHints ? { instructions } : {}),
  }))
  const parsed = bundle.safeParse({ format, profiles })
  if (!parsed.success) throw Error('Bitte 1 bis 50 gültige Profile auswählen.')
  const text = JSON.stringify(parsed.data, null, 2)
  if (new TextEncoder().encode(text).byteLength > maxProfileBytes)
    throw Error('Auswahl zu groß. Bitte weniger Profile auswählen.')
  return text
}

export function parseProfiles(text: string): ProfileData[] {
  if (new TextEncoder().encode(text).byteLength > maxProfileBytes)
    throw Error('Die Datei ist größer als 768 KiB.')
  try {
    const data = bundle.parse(JSON.parse(text.replace(/^\uFEFF/, '')))
    return data.profiles.map((p) => ({ ...p, instructions: p.instructions ?? '' }))
  } catch {
    throw Error(
      'Ungültige Profildatei. Prüfe das NEXUS-Format, die Modellkennungen und die Grenze von 50 Profilen.',
    )
  }
}

export function suggestNames(items: ProfileData[], existing: string[]) {
  const used = new Set(existing.map(profileKey))
  return items.map(({ name }) => {
    let next = name
    for (let i = 1; used.has(profileKey(next)); i++) {
      const suffix = i === 1 ? ' (Kopie)' : ' (Kopie ' + i + ')'
      const base = name
        .slice(0, 48 - suffix.length)
        .replace(/[\uD800-\uDBFF]$/, '')
        .trimEnd()
      next = base + suffix
    }
    used.add(profileKey(next))
    return next
  })
}

export function validateNames(names: string[], existing: string[]) {
  const used = new Set(existing.map(profileKey))
  return names.map((name) => {
    if (!profileData.shape.name.safeParse(name).success) return 'Gültigen Namen eingeben.'
    const key = profileKey(name)
    if (used.has(key)) return 'Name bereits vergeben.'
    used.add(key)
    return ''
  })
}
