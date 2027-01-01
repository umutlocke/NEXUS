import { useRef, useState, useEffect } from 'react'
import { X } from 'lucide-react'
import type { Snapshot } from '../shared/api'
import type { Form } from '../shared/tasks'
import type { Steps } from '../shared/plan'
import { applies } from '../shared/skills'
import { stepSelections } from './skill-selection'
import { SkillLibrary } from './skill-library'
import { ExchangeDialog } from './exchange'
export function Skills({
  data,
  close,
  insert,
}: {
  data: Snapshot
  close: () => void
  insert?: (text: string) => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [draft, set] = useState(localStorage.getItem('skill-draft') ?? '')
  const [notice, info] = useState('')
  const [managing, manage] = useState(false)
  const [exchangeOpen, setExchangeOpen] = useState(false)
  useEffect(() => ref.current?.showModal(), [])
  return (
    <>
      <dialog className="manual" ref={ref} aria-label="Skills" onClose={close}>
        <div className="bar">
          <h2>Skills</h2>
          <div className="spacer" />
          <button title="Skill-Bibliothek und Editor öffnen" onClick={() => manage(true)}>
            Verwalten
          </button>
          <button title="Wissen und Skills austauschen" onClick={() => setExchangeOpen(true)}>
            Austausch
          </button>
          <button title="Skills schließen" onClick={close}>
            <X />
          </button>
        </div>
      <p>
        Gemeinsam für alle Profile. Eine eingefügte Anleitung gehört zum sichtbaren Entwurf und geht
        beim Senden an die gewählten Modelle. Bei Online-Modellen verlässt sie diesen Rechner.
      </p>
      {data.rejected?.length ? <p role="alert">Übersprungen · {data.rejected.join(', ')}</p> : null}
      {data.skills?.map((s) => (
        <details key={s.id}>
          <summary>
            {s.name} · v{s.version}
          </summary>
          <small>
            Projekt · skills/{s.id}/SKILL.md · {s.description}
          </small>
          <p>{s.body}</p>
          {insert && (
            <button
              className="new"
              onClick={() => insert(s.name + ' v' + s.version + '\n' + s.body + '\n')}
            >
              In Auftrag einfügen
            </button>
          )}
        </details>
      ))}
      <label>
        Privater Entwurf
        <textarea
          value={draft}
          maxLength={4000}
          onChange={(e) => {
            set(e.target.value)
            info('')
          }}
          placeholder="Nur auf diesem Rechner, keine Zugangsdaten"
        />
      </label>
      <div className="bar">
        <button
          className="new"
          onClick={() => {
            try {
              localStorage.setItem('skill-draft', draft)
              info('Lokal gespeichert')
            } catch {
              info('Speichern fehlgeschlagen')
            }
          }}
        >
          Lokal speichern
        </button>
        {notice}
      </div>
      </dialog>
      {managing && <SkillLibrary team={data.team} close={() => manage(false)} />}
      {exchangeOpen && <ExchangeDialog close={() => setExchangeOpen(false)} />}
    </>
  )
}
export function SkillChoice({
  data,
  form,
  change,
  steps = [],
}: {
  data: Snapshot
  form: Form
  change: (f: Form) => void
  steps?: Steps
}) {
  const ids = form.skillIds ?? []
  const exclusions = form.skillExclusions ?? []
  const list = data.skills ?? []
  const suggested = new Map<string, { name: string; version: string }>()
  for (const { selection } of stepSelections(form, steps, data))
    for (const skill of selection.selected)
      if (!skill.manual) suggested.set(skill.id, { name: skill.name, version: skill.version })
  for (const id of exclusions) {
    const skill = list.find((item) => item.id === id)
    if (skill && !suggested.has(id)) suggested.set(id, { name: skill.name, version: skill.version })
  }
  return (
    <details>
      <summary>
        Skills · {ids.length} fest {form.suggest ? ' · Automatik an' : ' · Automatik aus'}
        {exclusions.length ? ` · ${exclusions.length} ausgeschlossen` : ''}
      </summary>
      <p>
        Ausgewählte Anleitungen werden jedem Schritt einschließlich Review mitgegeben. Bei
        Online-Modellen werden sie extern übertragen. Die automatische Auswahl läuft lokal und
        ohne Modellaufruf. Feste Skills haben Vorrang; nicht freigegebene, deaktivierte oder
        widersprüchliche Skills werden nie verwendet.
      </p>
      {suggested.size > 0 && (
        <fieldset className="skill-choice-suggestions">
          <legend>Vorschläge für diese Aufgabe</legend>
          {[...suggested.entries()].map(([id, info]) => (
            <label key={id} className="accept">
              <input
                type="checkbox"
                checked={exclusions.includes(id)}
                onChange={(e) =>
                  change({
                    ...form,
                    skillExclusions: e.target.checked
                      ? [...exclusions, id]
                      : exclusions.filter((item) => item !== id),
                  })
                }
              />
              {info.name} v{info.version} ausschließen
            </label>
          ))}
        </fieldset>
      )}
      {list.map((s) => (
        <details key={s.id}>
          <summary>
            {s.name} · v{s.version} {ids.includes(s.id) ? '✓' : ''}{' '}
            {applies(s, form.subtasks || form.title) ? '· Vorschlag' : ''}
          </summary>
          <p>
            Projekt · skills/{s.id}/SKILL.md · {s.description}
          </p>
          <p>{s.body}</p>
          <label className="accept">
            <input
              type="checkbox"
              checked={ids.includes(s.id)}
              disabled={ids.length >= 5 && !ids.includes(s.id)}
              onChange={(e) =>
                change({
                  ...form,
                  skillIds: e.target.checked ? [...ids, s.id] : ids.filter((id) => id !== s.id),
                })
              }
            />
            {s.name} immer verwenden
          </label>
        </details>
      ))}
      <label className="accept">
        <input
          type="checkbox"
          checked={!!form.suggest}
          onChange={(e) => change({ ...form, suggest: e.target.checked })}
        />
        Passende Skills pro Schritt automatisch verwenden
      </label>
      <p>
        {form.suggest
          ? 'Automatische Auswahl ist an. Einzelne Vorschläge können oben ausgeschlossen werden; die Aufgabe kann auch ohne Skill laufen.'
          : 'Automatische Auswahl ist aus. Es gelten nur die fest gewählten Skills; ohne feste Auswahl läuft die Aufgabe ohne Skill.'}
      </p>
      <button
        type="button"
        onClick={() => change({ ...form, skillIds: [], skillExclusions: [], suggest: false })}
      >
        Auswahl zurücksetzen
      </button>
    </details>
  )
}
