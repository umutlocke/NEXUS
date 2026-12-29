import { z } from 'zod'

const name = z.string().max(48)
export const unitDraft = z.strictObject({
  key: z.string().min(1).max(40),
  name,
  parent: z.string().max(40).nullable(),
})
export type UnitDraft = z.infer<typeof unitDraft>
export const maxEntries = 40
/** Deliberately without rights, providers and models. A template cannot grant or activate anything. */
export const structure = z.strictObject({
  units: z.array(unitDraft).max(maxEntries),
  roles: z
    .array(
      z.strictObject({
        key: z.string().min(1).max(40),
        name,
        unit: z.string().max(40).nullable(),
        brief: z.string().max(600),
      }),
    )
    .max(maxEntries),
})
export type Structure = z.infer<typeof structure>
export type Template = Structure & { id: string; name: string; description: string }

const unit = (key: string, name: string, parent: string | null = null) => ({ key, name, parent })
const role = (key: string, name: string, unit: string | null, brief: string) => ({
  key,
  name,
  unit,
  brief,
})

/** Starting points only. Every entry can be renamed, moved or removed before it is saved. */
export const starters: readonly Template[] = [
  {
    id: 'empty',
    name: 'Leerer Arbeitsbereich',
    description: 'Ohne Vorgaben beginnen und nur anlegen, was du brauchst.',
    units: [],
    roles: [],
  },
  {
    id: 'software',
    name: 'Softwareunternehmen',
    description: 'Produkt, Entwicklung und Qualität mit getrennter Prüfung.',
    units: [
      unit('product', 'Produkt'),
      unit('development', 'Entwicklung'),
      unit('quality', 'Qualität'),
    ],
    roles: [
      role(
        'owner',
        'Produktleitung',
        'product',
        'Formuliere Nutzerbedürfnisse, priorisiere Anforderungen und lege Erfolgskriterien fest.',
      ),
      role(
        'architect',
        'Softwarearchitektur',
        'development',
        'Prüfe Architekturentscheidungen, technische Risiken und Schnittstellen.',
      ),
      role(
        'developer',
        'Softwareentwicklung',
        'development',
        'Entwirf wartbare Lösungen und beschreibe Schnittstellen und Tests.',
      ),
      role(
        'tester',
        'Qualitätssicherung',
        'quality',
        'Leite Testfälle aus den Anforderungen ab und beschreibe Abweichungen nachvollziehbar.',
      ),
      role(
        'security',
        'IT-Sicherheit',
        'quality',
        'Prüfe Schutzbedarf und Zugriffe. Priorisiere Maßnahmen zum Schutz der Daten.',
      ),
    ],
  },
  {
    id: 'startup',
    name: 'Startup',
    description: 'Kleines Team für Idee, Produkt, Markt und Zahlen.',
    units: [
      unit('lead', 'Leitung'),
      unit('build', 'Produkt und Technik'),
      unit('market', 'Markt und Kunden'),
    ],
    roles: [
      role(
        'founder',
        'Geschäftsführung',
        'lead',
        'Setze Ziele, wäge Optionen ab und halte Entscheidungen mit ihren Gründen fest.',
      ),
      role(
        'finance',
        'Finanzen',
        'lead',
        'Vergleiche Kosten und Budgetannahmen. Kennzeichne fehlende Zahlen und Unsicherheiten.',
      ),
      role(
        'maker',
        'Produktentwicklung',
        'build',
        'Entwirf die kleinste sinnvolle Produktversion und plane ihre Umsetzung.',
      ),
      role(
        'marketing',
        'Marketing und Vertrieb',
        'market',
        'Beschreibe Zielgruppen und plane messbare Tests für die Ansprache neuer Kunden.',
      ),
    ],
  },
  {
    id: 'research',
    name: 'Forschung',
    description: 'Recherche, Auswertung und unabhängiges Gutachten.',
    units: [unit('sources', 'Recherche und Auswertung'), unit('publication', 'Veröffentlichung')],
    roles: [
      role(
        'principal',
        'Forschungsleitung',
        null,
        'Schärfe die Forschungsfrage, plane das Vorgehen und halte offene Fragen fest.',
      ),
      role(
        'researcher',
        'Recherche',
        'sources',
        'Prüfe Quellen und unterscheide belegte Ergebnisse, Annahmen und offene Fragen.',
      ),
      role(
        'analyst',
        'Datenauswertung',
        'sources',
        'Prüfe Datenqualität, Methoden und Aussagekraft. Mache Unsicherheiten sichtbar.',
      ),
      role(
        'writer',
        'Wissenschaftliche Redaktion',
        'publication',
        'Fasse Ergebnisse verständlich zusammen und achte auf vollständige Belege.',
      ),
      role(
        'referee',
        'Gutachten',
        'publication',
        'Prüfe Ergebnisse unabhängig und benenne konkrete Schwächen und Korrekturen.',
      ),
    ],
  },
  {
    id: 'assistant',
    name: 'Persönliche Assistenz',
    description: 'Unterstützung für eine Person, ohne Abteilungen.',
    units: [],
    roles: [
      role(
        'assistant',
        'Persönliche Assistenz',
        null,
        'Ordne offene Aufgaben, fasse Entscheidungen zusammen und bereite nächste Schritte vor.',
      ),
      role(
        'lookup',
        'Recherche',
        null,
        'Trage Informationen zusammen und nenne Quellen und offene Fragen.',
      ),
      role(
        'texts',
        'Texte und Korrespondenz',
        null,
        'Entwirf klare Texte und Antworten. Kennzeichne Stellen, die ich prüfen muss.',
      ),
    ],
  },
  {
    id: 'projects',
    name: 'Projektmanagement',
    description: 'Planung, Umsetzung und Kontrolle für ein Vorhaben.',
    units: [unit('control', 'Projektsteuerung'), unit('delivery', 'Umsetzung')],
    roles: [
      role(
        'manager',
        'Projektleitung',
        'control',
        'Plane Meilensteine, Zuständigkeiten und Abhängigkeiten. Markiere gefährdete Termine.',
      ),
      role(
        'risk',
        'Risiko und Qualität',
        'control',
        'Benenne Risiken früh und prüfe Ergebnisse anhand der Abnahmekriterien.',
      ),
      role(
        'expert',
        'Fachliche Umsetzung',
        'delivery',
        'Erarbeite die vereinbarten Ergebnisse und melde Hindernisse mit Vorschlägen.',
      ),
      role(
        'reporting',
        'Dokumentation und Berichte',
        'delivery',
        'Halte Stand, Entscheidungen und nächste Schritte knapp und nachvollziehbar fest.',
      ),
    ],
  },
]
