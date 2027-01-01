import type { Snapshot } from '../shared/api'
import { skillSelectionForStep, type Steps } from '../shared/plan'
import type { Form } from '../shared/tasks'
import { taskCategoryLabels, type SkillSelection } from '../shared/skill-selection'
import './skill-selection.css'

export function stepSelections(form: Form, steps: Steps, data: Snapshot) {
  return steps.map((step, index) => ({
    index,
    step,
    selection: skillSelectionForStep(form, step, data),
  }))
}

function originLabel(origin: string | undefined) {
  return origin === 'own' ? 'eigener Skill' : origin === 'bundled' ? 'mitgeliefert' : 'Herkunft unbekannt'
}

function SelectionCard({ selection }: { selection: SkillSelection }) {
  return (
    <>
      <p className="skill-preview-meta">
        Kontext {selection.budget.usedChars} / {selection.budget.maxChars} Zeichen · ca.{' '}
        {selection.budget.estimatedTokens} Tokens · höchstens {selection.budget.maxSkills} Skills ·{' '}
        {selection.auto ? 'Automatik an' : 'Automatik aus'} · Vorschau {selection.fingerprint}
      </p>
      <progress
        value={selection.budget.usedChars}
        max={selection.budget.maxChars}
        aria-label="Beanspruchtes Kontextbudget"
      />
      {selection.task.categories.length > 0 && (
        <p className="skill-preview-meta">
          Aufgabenarten:{' '}
          {selection.task.categories
            .map((hit) => `${taskCategoryLabels[hit.category]} (${hit.matches.slice(0, 2).join(', ')})`)
            .join(' · ')}
        </p>
      )}
      {selection.selected.length === 0 ? (
        <p>
          Kein Skill ausgewählt. Die Aufgabe kann ohne Skill ausgeführt werden.
          {!selection.auto && selection.manual.requested.length === 0
            ? ' Die automatische Auswahl ist aus.'
            : ''}
        </p>
      ) : (
        <div className="skill-preview-list">
          {selection.selected.map((skill) => (
            <article key={skill.id} className="skill-preview-item">
              <h4>
                {skill.name} <small>· {skill.id} v{skill.version}</small>{' '}
                {skill.manual && <span className="skill-tag">manuell</span>}
              </h4>
              <p className="skill-preview-meta">
                {originLabel(skill.origin)} · Prüfsumme {skill.revision.slice(0, 12)} · Rang {skill.score}{' '}
                Punkte
              </p>
              <ul>
                {skill.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
              <p className="skill-preview-meta">
                Benötigte Rechte: {skill.requiredRights.length ? skill.requiredRights.join(', ') : 'keine'}{' '}
                · Anbieter: {skill.requiredProviders.length ? skill.requiredProviders.join(', ') : 'alle'}{' '}
                · Werkzeuge: {skill.tools.length ? skill.tools.join(', ') : 'keine'}
              </p>
              <p className="skill-preview-meta">
                Kontext: {skill.contextChars} Zeichen · ca. {skill.estimatedTokens} Tokens
              </p>
              <details>
                <summary>
                  Inhalt, der als Anleitung an das Modell geht ({skill.contextChars} Zeichen)
                </summary>
                <pre className="skill-preview-content">{skill.content}</pre>
                <small>
                  Nur dieser Inhalt der SKILL.md wird als Anleitung gesendet. Kopfzeile, Gründe und
                  Prüfsumme werden nicht an das Modell übertragen. Skill-Texte ändern keine Rechte.
                </small>
              </details>
            </article>
          ))}
        </div>
      )}
      {selection.conflicts.length > 0 && (
        <div role="alert" className="skill-preview-warning">
          <strong>Widersprüche erkannt:</strong>
          <ul>
            {selection.conflicts.map((conflict, index) => (
              <li key={index}>
                {conflict.a} und {conflict.b}: {conflict.reason} · beibehalten: {conflict.a}
              </li>
            ))}
          </ul>
        </div>
      )}
      {selection.warnings.length > 0 && (
        <ul className="skill-preview-warning" role="status">
          {selection.warnings.map((warning, index) => (
            <li key={index}>{warning}</li>
          ))}
        </ul>
      )}
      {selection.excluded.length > 0 && (
        <details>
          <summary>Nicht verwendete Skills ({selection.excluded.length})</summary>
          <ul>
            {selection.excluded.map((item, index) => (
              <li key={item.id + '-' + index}>
                {item.name ?? item.id}
                {item.version ? ` v${item.version}` : ''}: {item.reason}
              </li>
            ))}
          </ul>
        </details>
      )}
      <details>
        <summary>Bedarf für die Modellwahl (Schnittstelle K08/K09/K13)</summary>
        <p className="skill-preview-meta">
          Aufgabenarten:{' '}
          {selection.modelRequirements.taskCategories.length
            ? selection.modelRequirements.taskCategories
                .map((category) => taskCategoryLabels[category])
                .join(', ')
            : 'keine'}
          <br />
          Benötigte Fähigkeiten:{' '}
          {selection.modelRequirements.requiredCapabilities.length
            ? selection.modelRequirements.requiredCapabilities.join(', ')
            : 'keine'}
          <br />
          Anbieter: {selection.modelRequirements.providers.join(', ') || 'keine Einschränkung'} · Rechte:{' '}
          {selection.modelRequirements.rights.join(', ') || 'keine'} · Werkzeuge:{' '}
          {selection.modelRequirements.tools.join(', ') || 'keine'}
          <br />
          Kontext: {selection.modelRequirements.contextChars} Zeichen · ca.{' '}
          {selection.modelRequirements.estimatedTokens} Tokens. K11 trifft keine Modellwahl; die
          Modellsteuerung bleibt bei K08/K09/K13.
        </p>
      </details>
    </>
  )
}

export function SkillSelectionPreview({
  form,
  steps,
  data,
}: {
  form: Form
  steps: Steps
  data: Snapshot
}) {
  if (!steps.length) return null
  const selections = stepSelections(form, steps, data)
  return (
    <section className="skill-preview" aria-label="Skill-Auswahl vor dem Start">
      <h3>Skill-Auswahl vor dem Start</h3>
      <p>
        Die Auswahl läuft lokal und ohne Modellaufruf. Sie zeigt vor der Ausführung ausgewählte
        Skills, Gründe, Version, gesendeten Inhalt, Kontext und benötigte Rechte. Wird ein Skill
        geändert, wird der bisherige Plan ungültig und muss neu geprüft werden.
      </p>
      {selections.map(({ index, step, selection }) => (
        <details key={index} className="skill-preview-step" open>
          <summary>
            Schritt {index + 1} · {step.agent.name} · {step.line}
          </summary>
          <SelectionCard selection={selection} />
        </details>
      ))}
    </section>
  )
}
