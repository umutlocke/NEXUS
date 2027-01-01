import { useSyncExternalStore } from 'react'

export const themes = { dark: 'Dunkel', light: 'Hell', system: 'Wie das System' } as const
export type Theme = keyof typeof themes
export const texts = [90, 100, 110, 125, 140]
export const scales = [80, 90, 100, 110, 125, 150]
export type Prefs = {
  theme: Theme
  /** Size of the letters in percent. Areas keep their size. */
  text: number
  /** 'less' switches movement off. 'system' follows the operating system. */
  motion: 'system' | 'less'
  /** Return to the last view and draft after a restart. */
  resume: boolean
  notify: boolean
}
export const standard: Prefs = {
  theme: 'dark',
  text: 100,
  motion: 'system',
  resume: true,
  notify: false,
}

/** Damaged or unknown values fall back one by one. The theme keeps its older place. */
export function readPrefs(store: Pick<Storage, 'getItem'>): Prefs {
  let saved: Partial<Record<keyof Prefs, unknown>> = {}
  try {
    const value: unknown = JSON.parse(store.getItem('prefs') ?? '{}')
    if (value && typeof value === 'object') saved = value
  } catch {
    // Unreadable settings count as missing.
  }
  const theme = store.getItem('theme')
  return {
    theme: theme && Object.hasOwn(themes, theme) ? (theme as Theme) : standard.theme,
    text: texts.includes(saved.text as number) ? (saved.text as number) : standard.text,
    motion: saved.motion === 'less' ? 'less' : 'system',
    resume: saved.resume !== false,
    notify: saved.notify === true,
  }
}

let current: Prefs | undefined
const listeners = new Set<() => void>()
const listen = (fn: () => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
export const prefs = () => (current ??= readPrefs(localStorage))
export function savePrefs(change: Partial<Prefs>) {
  const { theme, ...rest } = (current = { ...prefs(), ...change })
  localStorage.setItem('theme', theme)
  localStorage.setItem('prefs', JSON.stringify(rest))
  listeners.forEach((fn) => fn())
}
export const usePrefs = () => useSyncExternalStore(listen, prefs)

const query = '(prefers-color-scheme: light)'
const watchSystem = (fn: () => void) => {
  const media = matchMedia(query)
  media.addEventListener('change', fn)
  return () => media.removeEventListener('change', fn)
}
export function useLight() {
  const { theme } = usePrefs()
  const system = useSyncExternalStore(watchSystem, () => matchMedia(query).matches)
  return theme === 'system' ? system : theme === 'light'
}

export type Place = { page: string; run: string; sidebar: boolean; prompt: string }
/** Only pages that still exist are restored. A missing order is ignored by the caller. */
export function readPlace(store: Pick<Storage, 'getItem'>, pages: readonly string[]): Place {
  const none = {
    page: pages.includes('start') ? 'start' : 'home',
    run: '',
    sidebar: true,
    prompt: '',
  }
  try {
    const value = JSON.parse(store.getItem('place') ?? 'null') as Partial<Place> | null
    if (!value || typeof value !== 'object') return none
    return {
      page: pages.includes(value.page!) ? value.page! : 'home',
      run: typeof value.run === 'string' ? value.run : '',
      sidebar: value.sidebar !== false,
      prompt: typeof value.prompt === 'string' ? value.prompt.slice(0, 12000) : '',
    }
  } catch {
    return none
  }
}
