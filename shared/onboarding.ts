import { z } from 'zod'
import { initialPolicy, permission, profileData, rules, validProfileModel, type Team } from './api'
import { clearText } from './text'
import { labels, local } from './models'
import { profileKey } from './profiles'
import { maxEntries, structure, unitDraft, type Structure } from './templates'

export const steps = [
  'welcome',
  'template',
  'organization',
  'projects',
  'providers',
  'team',
  'rights',
  'summary',
] as const
export const step = z.enum(steps)
export type Step = z.infer<typeof step>

/** Offered here on purpose as a fixed list. A new paid provider does not appear by itself. */
export const offered = ['codex', 'claude', 'ollama', 'studio'] as const
const offer = z.enum(offered)
export type Offered = z.infer<typeof offer>

/** Rights agents can use today. All others stay forbidden. */
export const setupRights = [
  'online',
  'review',
  'context',
  'contact',
  'filesRead',
  'filesEdit',
  'delegation',
] as const
const roleDraft = z.strictObject({
  ...structure.shape.roles.element.shape,
  provider: offer.nullable(),
  person: z.string().max(48),
  model: z.string().max(100),
  /** Only what the user changed. Everything else follows the cautious default. */
  rights: z.partialRecord(z.enum(setupRights), permission),
})
export type RoleDraft = z.infer<typeof roleDraft>
export const draft = z.strictObject({
  template: z.string().max(40),
  workspace: z.string().max(48),
  organization: z.string().max(48),
  units: z.array(unitDraft).max(maxEntries),
  roles: z.array(roleDraft).max(maxEntries),
  providers: z.array(offer).max(offered.length),
  skipped: z.array(step).max(steps.length),
  saveAs: z.string().max(48),
})
export type Draft = z.infer<typeof draft>
export const blank = (workspace = ''): Draft => ({
  template: '',
  workspace,
  organization: '',
  units: [],
  roles: [],
  providers: [],
  skipped: [],
  saveAs: '',
})

export const maxTemplates = 20
export const maxFolders = 20
export const onboardingAction = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('read') }),
  z.strictObject({ type: z.literal('save'), step, draft }),
  z.strictObject({ type: z.literal('hide') }),
  z.strictObject({ type: z.literal('restart') }),
  z.strictObject({ type: z.literal('pick-folder') }),
  z.strictObject({ type: z.literal('drop-folder'), path: z.string().max(4096) }),
  z.strictObject({ type: z.literal('drop-template'), id: z.uuid() }),
  z.strictObject({ type: z.literal('apply'), draft }),
])
export type OnboardingAction = z.infer<typeof onboardingAction>
export type OwnTemplate = Structure & { id: string; name: string }
export type Applied = {
  units: number
  positions: number
  agents: number
  projects: number
  template: string
}
export type Onboarding = {
  status: 'new' | 'open' | 'skipped' | 'done'
  /** True while the profile holds no work and no team. */
  fresh: boolean
  damaged: boolean
  step: Step
  draft: Draft
  workspace: string
  folders: string[]
  templates: OwnTemplate[]
  applied?: Applied
}

export const plain = ({ units, roles }: Structure): Structure => ({
  units: units.map(({ key, name, parent }) => ({ key, name, parent })),
  roles: roles.map(({ key, name, unit, brief }) => ({ key, name, unit, brief })),
})
export const newRole = (role: Structure['roles'][number]): RoleDraft => ({
  ...role,
  provider: null,
  person: '',
  model: '',
  rights: {},
})
export const policyOf = (role: RoleDraft) => ({ ...initialPolicy, ...role.rights })

/** What is really created. Entries of skipped steps stay in the draft but have no effect. */
export function effective(input: Draft): Draft {
  const off = (s: Step) => input.skipped.includes(s)
  const named = !off('organization')
  return {
    ...input,
    workspace: named ? input.workspace.trim() : '',
    organization: named ? input.organization.trim() : '',
    units: named ? input.units.map((u) => ({ ...u, name: u.name.trim() })) : [],
    roles: off('team')
      ? []
      : input.roles.map((r) => ({
          ...r,
          name: r.name.trim(),
          person: r.person.trim(),
          model: r.model.trim(),
          brief: r.brief.trim(),
          unit: named ? r.unit : null,
          provider: off('providers') ? null : r.provider,
          rights: off('rights') ? {} : r.rights,
        })),
    saveAs: input.saveAs.trim(),
  }
}

export type Problem = { step: Step; key: string; field: string; text: string }
const fine = (name: string) => profileData.shape.name.safeParse(name).success
const unclear = 'Bitte ohne Zeilenumbrüche und unsichtbare Sonderzeichen eingeben.'

export function problems(
  input: Draft,
  team: Pick<Team, 'agents'>,
  own: { name: string }[] = [],
): Problem[] {
  const plan = effective(input)
  const found: Problem[] = []
  const add = (step: Step, key: string, field: string, text: string) =>
    found.push({ step, key, field, text })
  const names = (list: string[]) => new Set(list.map(profileKey))

  if (plan.workspace && !fine(plan.workspace)) add('organization', '', 'workspace', unclear)
  if (plan.organization && !fine(plan.organization))
    add('organization', '', 'organization', unclear)
  const units = names(plan.organization ? [plan.organization] : [])
  const parents = new Map(plan.units.map((u) => [u.key, u.parent]))
  for (const u of plan.units) {
    if (!u.name) add('organization', u.key, 'name', 'Gib der Abteilung einen Namen.')
    else if (!fine(u.name)) add('organization', u.key, 'name', unclear)
    else if (units.has(profileKey(u.name)))
      add(
        'organization',
        u.key,
        'name',
        '„' + u.name + '“ kommt doppelt vor. Wähle einen anderen Namen.',
      )
    units.add(profileKey(u.name))
    const seen = new Set([u.key])
    for (let p = u.parent; p !== null; p = parents.get(p) ?? null) {
      if (seen.has(p) || !parents.has(p)) {
        add('organization', u.key, 'parent', 'Wähle eine andere übergeordnete Abteilung.')
        break
      }
      seen.add(p)
    }
  }

  const roles = names([])
  const people = names(team.agents.map((a) => a.name))
  for (const r of plan.roles) {
    if (!r.name) add('team', r.key, 'name', 'Gib der Rolle einen Namen.')
    else if (!fine(r.name)) add('team', r.key, 'name', unclear)
    else if (roles.has(profileKey(r.name)))
      add('team', r.key, 'name', '„' + r.name + '“ kommt doppelt vor. Wähle einen anderen Namen.')
    roles.add(profileKey(r.name))
    if (r.unit !== null && !parents.has(r.unit))
      add('team', r.key, 'unit', 'Die Abteilung gibt es nicht mehr. Wähle eine andere.')
    if (!clearText(r.brief)) add('team', r.key, 'brief', 'Der Text enthält unsichtbare Zeichen.')
    if (!r.provider) continue
    if (!r.person) add('team', r.key, 'person', 'Gib dem Mitarbeiter einen Namen.')
    else if (!fine(r.person)) add('team', r.key, 'person', unclear)
    else if (people.has(profileKey(r.person)))
      add('team', r.key, 'person', '„' + r.person + '“ gibt es schon. Wähle einen anderen Namen.')
    people.add(profileKey(r.person))
    if (local(r.provider) && !r.model)
      add(
        'team',
        r.key,
        'model',
        'Wähle ein Modell. ' + labels[r.provider] + ' braucht eine feste Angabe.',
      )
    else if (!validProfileModel(r.provider, r.model))
      add(
        'team',
        r.key,
        'model',
        local(r.provider)
          ? 'Ungültige lokale Modellkennung. Erlaubt sind Hersteller/Modell sowie Buchstaben, Zahlen und . _ - : / @, höchstens 100 Zeichen.'
          : 'Modellkennungen enthalten nur Buchstaben, Zahlen, Punkt, Doppelpunkt und Striche.',
      )
  }

  if (plan.saveAs) {
    if (!fine(plan.saveAs)) add('summary', '', 'saveAs', unclear)
    else if (names(own.map((t) => t.name)).has(profileKey(plan.saveAs)))
      add('summary', '', 'saveAs', 'Eine eigene Vorlage mit diesem Namen gibt es schon.')
    else if (own.length >= maxTemplates)
      add(
        'summary',
        '',
        'saveAs',
        'Höchstens ' + maxTemplates + ' eigene Vorlagen. Lösche zuerst eine.',
      )
    else if (!plan.units.length && !plan.roles.length)
      add('summary', '', 'saveAs', 'Eine Vorlage braucht mindestens eine Abteilung oder Rolle.')
  }
  return found
}

/** Actions a role may take without asking. Shown again before anything is created. */
export const allowed = (role: RoleDraft) =>
  setupRights.filter((key) => role.rights[key] === 'allow').map((key) => rules[key])

const people = ['Atlas', 'Nova', 'Vega', 'Orion', 'Lyra', 'Juno', 'Mira', 'Kepler', 'Luna', 'Rigel']
export function suggestPerson(taken: string[]) {
  const used = new Set(taken.map(profileKey))
  for (let round = 1; ; round++)
    for (const name of people) {
      const next = round === 1 ? name : name + ' ' + round
      if (!used.has(profileKey(next))) return next
    }
}
