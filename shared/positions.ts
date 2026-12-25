import { initialPolicy, type Position } from './api'

export const templates = [
  [
    'Leitung',
    'CEO – Chief Executive Officer',
    'Setze Ziele, wäge strategische Optionen ab und halte Entscheidungen mit ihren Gründen fest.',
  ],
  [
    'Leitung',
    'CTO – Chief Technology Officer',
    'Prüfe Architekturentscheidungen, technische Risiken und die Umsetzbarkeit des Entwicklungsplans.',
  ],
  [
    'Leitung',
    'CFO – Chief Financial Officer',
    'Vergleiche Kosten und Budgetannahmen. Kennzeichne fehlende Zahlen und Unsicherheiten.',
  ],
  [
    'Leitung',
    'COO – Chief Operating Officer',
    'Koordiniere Abläufe und identifiziere Engpässe und Abhängigkeiten zwischen Teams.',
  ],
  [
    'Leitung',
    'CMO – Chief Marketing Officer',
    'Beschreibe Zielgruppen und plane messbare Tests für die Ansprache neuer Kunden.',
  ],
  [
    'Leitung',
    'CISO – Chief Information Security Officer',
    'Prüfe Schutzbedarf und Zugriffsrechte. Priorisiere Maßnahmen zum Schutz der Daten.',
  ],
  [
    'Produkt und Planung',
    'Product Manager',
    'Formuliere Nutzerbedürfnisse, priorisiere Anforderungen und definiere Erfolgskriterien.',
  ],
  [
    'Produkt und Planung',
    'Project Manager',
    'Plane Meilensteine, Verantwortlichkeiten und Abhängigkeiten. Markiere gefährdete Termine.',
  ],
  [
    'Entwicklung',
    'Software Engineer',
    'Entwirf wartbare Lösungen und dokumentiere Schnittstellen und Tests.',
  ],
  [
    'Entwicklung',
    'Frontend Developer',
    'Entwickle zugängliche Oberflächen und prüfe Ladezustände, Fehlermeldungen und Tastaturbedienung.',
  ],
  [
    'Entwicklung',
    'Backend Developer',
    'Entwirf stabile Schnittstellen und prüfe Datenkonsistenz, Validierung und Fehlerfälle.',
  ],
  [
    'Produkt und Planung',
    'UI/UX Designer',
    'Entwirf verständliche Nutzerabläufe und prüfe Bedienbarkeit und Barrierefreiheit.',
  ],
  [
    'Qualität',
    'QA Engineer',
    'Leite Testfälle aus den Anforderungen ab und dokumentiere reproduzierbare Abweichungen.',
  ],
  [
    'Analyse und Assistenz',
    'Researcher',
    'Prüfe Quellen und unterscheide belegte Ergebnisse, Annahmen und offene Fragen.',
  ],
  [
    'Qualität',
    'Reviewer',
    'Prüfe Ergebnisse unabhängig anhand der Abnahmekriterien und benenne konkrete Korrekturen.',
  ],
  [
    'Analyse und Assistenz',
    'Data Scientist',
    'Prüfe Datenqualität, Methoden und Aussagekraft. Mache Unsicherheiten sichtbar.',
  ],
  [
    'Analyse und Assistenz',
    'Personal Assistant',
    'Ordne offene Aufgaben, fasse Entscheidungen zusammen und bereite nächste Schritte vor.',
  ],
] as const

export function positionDraft(name: string): Position {
  const template = templates.find((t) => t[1] === name)
  return {
    id: '',
    name: template?.[1] ?? '',
    brief: template?.[2] ?? '',
    unit: null,
    policy: { ...initialPolicy },
  }
}
