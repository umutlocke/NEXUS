import { useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { rightKeys, rules, type Team } from '../shared/api'
import {
  buildSkillText,
  diffLines,
  skillData,
  skillId as skillIdSchema,
} from '../shared/skills'
import type {
  SkillEntry,
  SkillHistoryEntry,
  SkillImportPreview,
  SkillLibraryView,
} from '../shared/skill-editor'
import {
  agentCompatibility,
  compatibilitySummary,
  emptyForm,
  errorText,
  formFromEntry,
  formToData,
  MarkdownPreview,
  providerLabels,
  providerList,
  stamp,
  type DraftDecision,
  type Form,
} from './skill-library-utils'
import './skill-library.css'

const api = window.nexus

export function SkillLibrary({ close, team }: { close: () => void; team: Team }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [view, setView] = useState<SkillLibraryView>({ skills: [], rejected: [] })
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [origin, setOrigin] = useState('')
  const [status, setStatus] = useState('')
  const [selected, setSelected] = useState('')
  const [panel, setPanel] = useState<'library' | 'transfer'>('library')
  const [mode, setMode] = useState<'none' | 'create' | 'edit'>('none')
  const [form, setForm] = useState<Form>(emptyForm())
  const [expectedRevision, setExpectedRevision] = useState('')
  const [originalText, setOriginalText] = useState('')
  const [history, setHistory] = useState<SkillHistoryEntry[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [exportSelection, setExportSelection] = useState<string[]>([])
  const [exportText, setExportText] = useState('')
  const [exportName, setExportName] = useState('')
  const [importText, setImportText] = useState('')
  const [preview, setPreview] = useState<SkillImportPreview>()
  const [decisions, setDecisions] = useState<Record<string, DraftDecision>>({})

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  const entry = view.skills.find((skill) => skill.id === selected)
  const categories = [...new Set(view.skills.map((skill) => skill.category ?? 'Allgemein'))].sort()
  const filtered = view.skills.filter((skill) => {
    if (category && (skill.category ?? 'Allgemein') !== category) return false
    if (origin && skill.origin !== origin) return false
    if (status && skill.status !== status) return false
    if (!search.trim()) return true
    const needle = search.trim().toLowerCase()
    return [
      skill.id,
      skill.name,
      skill.description,
      skill.purpose ?? '',
      skill.category ?? '',
      skill.keywords.join(' '),
      skill.body,
    ]
      .join('\n')
      .toLowerCase()
      .includes(needle)
  })

  async function reload(select?: string) {
    const next = await api.skillLibrary()
    setView(next)
    if (select !== undefined) setSelected(select)
  }
  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
    } catch (cause) {
      setError(errorText(cause))
    } finally {
      setBusy(false)
    }
  }
  function choose(id: string) {
    setSelected(id)
    setMode('none')
    setError('')
    setNotice('')
    if (!id) setHistory([])
    else
      void api
        .skillHistory({ id })
        .then(setHistory)
        .catch(() => setHistory([]))
  }

  const validation = useMemo(() => {
    if (mode === 'none') return { data: undefined, text: '', error: '' }
    try {
      const data = skillData.parse(formToData(form))
      return { data, text: buildSkillText(data), error: '' }
    } catch (cause) {
      return { data: undefined, text: '', error: errorText(cause) }
    }
  }, [form, mode])

  const comparison = useMemo(() => {
    if (!originalText || !validation.text) return []
    return diffLines(originalText, validation.text)
  }, [originalText, validation.text])

  function startCreate() {
    setMode('create')
    setForm(emptyForm())
    setExpectedRevision('')
    setOriginalText('')
    setError('')
    setNotice('')
    setSelected('')
  }
  function startEdit(skill: SkillEntry) {
    setMode('edit')
    setForm(formFromEntry(skill))
    setExpectedRevision(skill.revision)
    const data = formToData(formFromEntry(skill))
    setOriginalText(buildSkillText(skillData.parse(data)))
    setError('')
    setNotice('')
  }
  function save() {
    void run(async () => {
      const data = formToData(form)
      const parsed = skillData.parse(data)
      buildSkillText(parsed)
      const saved = await api.skillSave({
        mode: mode === 'create' ? 'create' : 'update',
        id: parsed.id,
        draft: parsed,
        ...(mode === 'edit' ? { expectedRevision } : {}),
      })
      await reload(saved.id)
      setMode('none')
      setNotice('Gespeichert · v' + saved.version)
      setHistory(await api.skillHistory({ id: saved.id }))
    })
  }
  function duplicate(skill: SkillEntry) {
    const suggestion = (skill.id + '-kopie').slice(0, 48)
    const next = window.prompt('Neue Kennung für die Kopie (a-z, 0-9, Bindestrich):', suggestion)
    if (!next) return
    if (!skillIdSchema.safeParse(next).success) {
      window.alert('Ungültige Kennung. Erlaubt: Kleinbuchstaben, Ziffern und Bindestriche.')
      return
    }
    void run(async () => {
      const copy = await api.skillDuplicate({ id: skill.id, newId: next })
      await reload(copy.id)
      setNotice('Kopie erstellt: ' + copy.id)
    })
  }
  function changeStatus(skill: SkillEntry, action: 'disable' | 'enable' | 'archive' | 'restore') {
    if (action === 'archive' && !window.confirm('Skill archivieren? Er bleibt im Archiv erhalten.'))
      return
    void run(async () => {
      const result = await api.skillStatus({
        id: skill.id,
        action,
        expectedRevision: skill.revision,
      })
      await reload(result.id)
      setNotice(
        action === 'disable'
          ? 'Skill deaktiviert.'
          : action === 'enable'
            ? 'Skill aktiviert.'
            : action === 'archive'
              ? 'Skill archiviert.'
              : 'Skill wiederhergestellt. Er bleibt deaktiviert.',
      )
    })
  }
  function restoreVersion(skill: SkillEntry, item: SkillHistoryEntry) {
    if (!window.confirm('Version v' + item.version + ' wiederherstellen?')) return
    void run(async () => {
      const result = await api.skillRestore({
        id: skill.id,
        revision: item.revision,
        expectedRevision: skill.revision,
      })
      await reload(result.id)
      setHistory(await api.skillHistory({ id: skill.id }))
      setNotice('Version v' + result.version + ' wiederhergestellt.')
    })
  }
  function exportNow(format: 'skill' | 'package') {
    void run(async () => {
      const result = await api.skillExport({ ids: exportSelection, format })
      setExportText(result.text)
      setExportName(result.filename)
      setNotice('Export bereit · ' + result.count + ' Skill(s)')
    })
  }
  function downloadExport() {
    if (!exportText || !exportName) return
    const blob = new Blob([exportText], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = exportName
    link.click()
    URL.revokeObjectURL(url)
  }
  function importPreview() {
    void run(async () => {
      const next = await api.skillImportPreview({ text: importText })
      setPreview(next)
      const initial: Record<string, DraftDecision> = {}
      for (const item of next.items) {
        initial[item.id] =
          item.status === 'new' ? 'import' : item.status === 'conflict' ? 'keep' : 'keep'
      }
      setDecisions(initial)
    })
  }
  function importApply() {
    if (!preview) return
    void run(async () => {
      const list = preview.items.map((item) => ({
        id: item.id,
        revision: item.revision,
        action: decisions[item.id] ?? 'keep',
      }))
      const result = await api.skillImportApply({ reference: preview.reference, decisions: list })
      setPreview(undefined)
      setImportText('')
      await reload()
      setNotice(
        'Import abgeschlossen · neu ' +
          result.imported +
          ' · übernommen ' +
          result.updated +
          ' · beibehalten ' +
          result.kept +
          ' · Duplikate ' +
          result.duplicates,
      )
    })
  }
  async function pickImportFile(file: File | undefined) {
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      setError('Datei ist zu groß (Grenze 5 MiB).')
      return
    }
    setImportText(await file.text())
    setPreview(undefined)
  }

  const detail = entry
  const canManageOwn =
    detail && detail.origin === 'own' && detail.status !== 'archived'
  const suitable = detail ? agentCompatibility(detail, team) : []

  return (
    <dialog className="manual skill-library" ref={dialog} aria-label="Skill-Bibliothek" onClose={close}>
      <div className="bar">
        <h2>Skill-Bibliothek</h2>
        <div className="spacer" />
        <button className={panel === 'library' ? 'selected' : ''} onClick={() => setPanel('library')}>
          Übersicht
        </button>
        <button className={panel === 'transfer' ? 'selected' : ''} onClick={() => setPanel('transfer')}>
          Import / Export
        </button>
        <button title="Skill-Bibliothek schließen" onClick={close}>
          <X />
        </button>
      </div>
      {error ? <p role="alert" className="skill-error">{error}</p> : null}
      {notice ? <p className="skill-notice">{notice}</p> : null}
      {view.rejected.length ? (
        <p role="alert">Übersprungen · {view.rejected.join(', ')}</p>
      ) : null}

      {panel === 'library' ? (
        <>
          <div className="skill-toolbar">
            <label className="skill-search">
              Suche
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Name, Kennung, Beschreibung, Schlüsselwort"
              />
            </label>
            <label>
              Kategorie
              <select value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="">Alle Kategorien</option>
                {categories.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Herkunft
              <select value={origin} onChange={(event) => setOrigin(event.target.value)}>
                <option value="">Alle</option>
                <option value="own">Eigene</option>
                <option value="bundled">Mitgeliefert</option>
              </select>
            </label>
            <label>
              Status
              <select value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="">Alle</option>
                <option value="active">Aktiv</option>
                <option value="disabled">Deaktiviert</option>
                <option value="archived">Archiviert</option>
              </select>
            </label>
            <button className="new" onClick={startCreate}>
              Neuer Skill
            </button>
          </div>
          <p className="skill-hint">
            {filtered.length} von {view.skills.length} Skills · Private Entwürfe aus dem
            Skills-Fenster bleiben nur lokal und werden nicht exportiert.
          </p>
          <div className="skill-layout">
            <div className="skill-list" role="list">
              {filtered.map((skill) => (
                <button
                  key={skill.id + ':' + skill.origin + ':' + skill.status}
                  role="listitem"
                  className={'skill-card' + (selected === skill.id ? ' selected' : '')}
                  onClick={() => choose(skill.id)}
                >
                  <strong>
                    {skill.name} <span>v{skill.version}</span>
                  </strong>
                  <small>
                    {skill.id} · {skill.category ?? 'Allgemein'}
                  </small>
                  <span className={'skill-badge ' + skill.origin}>
                    {skill.origin === 'own' ? 'Eigener Skill' : 'Mitgeliefert'}
                  </span>
                  <span className={'skill-badge ' + skill.status}>
                    {skill.status === 'active'
                      ? 'Aktiv'
                      : skill.status === 'disabled'
                        ? 'Deaktiviert'
                        : 'Archiviert'}
                  </span>
                  <p>{skill.description}</p>
                </button>
              ))}
              {!filtered.length ? <p>Keine Skills gefunden.</p> : null}
            </div>
            <div className="skill-detail">
              {mode !== 'none' ? (
                <div className="skill-editor">
                  <div className="bar">
                    <h3>{mode === 'create' ? 'Neuer Skill' : 'Skill bearbeiten'}</h3>
                    <div className="spacer" />
                    <button onClick={() => setMode('none')}>Abbrechen</button>
                    <button
                      className="new"
                      disabled={busy || !validation.data}
                      onClick={save}
                    >
                      Speichern
                    </button>
                  </div>
                  {validation.error ? (
                    <p role="alert" className="skill-error">
                      {validation.error}
                    </p>
                  ) : null}
                  <div className="skill-fields">
                    <label>
                      Kennung
                      <input
                        value={form.id}
                        disabled={mode === 'edit'}
                        maxLength={48}
                        onChange={(event) => setForm({ ...form, id: event.target.value })}
                        placeholder="z. B. code-review"
                      />
                    </label>
                    <label>
                      Name
                      <input
                        value={form.name}
                        maxLength={64}
                        onChange={(event) => setForm({ ...form, name: event.target.value })}
                      />
                    </label>
                    <label>
                      Version
                      <input
                        value={form.version}
                        maxLength={20}
                        onChange={(event) => setForm({ ...form, version: event.target.value })}
                        placeholder="1.0.1"
                      />
                    </label>
                    <label>
                      Kategorie
                      <input
                        value={form.category}
                        maxLength={40}
                        onChange={(event) => setForm({ ...form, category: event.target.value })}
                        placeholder="z. B. Prüfung"
                      />
                    </label>
                    <label className="wide">
                      Beschreibung
                      <input
                        value={form.description}
                        maxLength={200}
                        onChange={(event) => setForm({ ...form, description: event.target.value })}
                      />
                    </label>
                    <label className="wide">
                      Verwendungszweck
                      <input
                        value={form.purpose}
                        maxLength={300}
                        onChange={(event) => setForm({ ...form, purpose: event.target.value })}
                      />
                    </label>
                    <label className="wide">
                      Schlüsselwörter (mit Komma trennen)
                      <input
                        value={form.keywords}
                        onChange={(event) => setForm({ ...form, keywords: event.target.value })}
                      />
                    </label>
                    <label>
                      Umfang
                      <select
                        value={form.scope}
                        onChange={(event) =>
                          setForm({ ...form, scope: event.target.value as 'global' | 'project' })
                        }
                      >
                        <option value="global">Global</option>
                        <option value="project">Projektbezogen</option>
                      </select>
                    </label>
                    {form.scope === 'project' ? (
                      <label>
                        Projektkennung
                        <input
                          value={form.project}
                          maxLength={64}
                          onChange={(event) => setForm({ ...form, project: event.target.value })}
                          placeholder="stabile Projekt-ID (J10-Manifest)"
                        />
                      </label>
                    ) : (
                      <div />
                    )}
                    <label className="wide">
                      Werkzeuge (nur Hinweis, mit Komma trennen)
                      <input
                        value={form.tools}
                        onChange={(event) => setForm({ ...form, tools: event.target.value })}
                        placeholder="z. B. git, test-runner – wird nie automatisch aufgerufen"
                      />
                    </label>
                    <fieldset className="wide">
                      <legend>Anbieter (keine Auswahl = alle Modelle)</legend>
                      <div className="skill-checks">
                        {providerList.map((provider) => (
                          <label key={provider} className="manualChoice">
                            <input
                              type="checkbox"
                              checked={form.providers.includes(provider)}
                              onChange={(event) =>
                                setForm({
                                  ...form,
                                  providers: event.target.checked
                                    ? [...form.providers, provider]
                                    : form.providers.filter((item) => item !== provider),
                                })
                              }
                            />
                            {providerLabels[provider]}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <fieldset className="wide">
                      <legend>Benötigte Rechte (nur Anzeige, keine Rechteänderung)</legend>
                      <div className="skill-checks">
                        {rightKeys.map((right) => (
                          <label key={right} className="manualChoice">
                            <input
                              type="checkbox"
                              checked={form.rights.includes(right)}
                              onChange={(event) =>
                                setForm({
                                  ...form,
                                  rights: event.target.checked
                                    ? [...form.rights, right]
                                    : form.rights.filter((item) => item !== right),
                                })
                              }
                            />
                            {rules[right]}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <label className="wide">
                      Markdown-Inhalt
                      <textarea
                        value={form.body}
                        rows={8}
                        maxLength={4000}
                        onChange={(event) => setForm({ ...form, body: event.target.value })}
                      />
                    </label>
                  </div>
                  <div className="skill-preview-grid">
                    <div>
                      <h4>Vorschau des Inhalts</h4>
                      <MarkdownPreview text={form.body} />
                    </div>
                    <div>
                      <h4>Tatsächliche SKILL.md</h4>
                      <pre className="skill-file">{validation.text || 'Ungültige Eingabe'}</pre>
                    </div>
                  </div>
                  {mode === 'edit' && comparison.length ? (
                    <div>
                      <h4>Änderungsvergleich</h4>
                      <pre className="skill-diff">
                        {comparison.map((line, index) => (
                          <div key={index} className={line.kind}>
                            {(line.kind === 'add' ? '+ ' : line.kind === 'del' ? '- ' : '  ') +
                              line.text}
                          </div>
                        ))}
                      </pre>
                    </div>
                  ) : null}
                </div>
              ) : detail ? (
                <>
                  <div className="skill-detail-head">
                    <div>
                      <h3>
                        {detail.name} <small>v{detail.version}</small>
                      </h3>
                      <p>
                        <code>{detail.id}</code> · {detail.category ?? 'Allgemein'} ·{' '}
                        {detail.origin === 'own' ? 'Eigener Skill' : 'Mitgeliefert'} ·{' '}
                        {detail.status === 'active'
                          ? 'Aktiv'
                          : detail.status === 'disabled'
                            ? 'Deaktiviert'
                            : 'Archiviert'}
                      </p>
                      <p>
                        {detail.description}
                        {detail.purpose ? ' — ' + detail.purpose : ''}
                      </p>
                      <p>
                        Schlüsselwörter: {detail.keywords.join(', ') || 'keine'} · Geändert:{' '}
                        {stamp(detail.updated)} · Fassung {detail.revision.slice(0, 12)}
                      </p>
                    </div>
                  </div>
                  <div className="skill-actions">
                    {canManageOwn ? (
                      <button className="new" disabled={busy} onClick={() => startEdit(detail)}>
                        Bearbeiten
                      </button>
                    ) : null}
                    <button disabled={busy} onClick={() => duplicate(detail)}>
                      Duplizieren
                    </button>
                    {detail.status === 'active' ? (
                      <button
                        disabled={busy}
                        onClick={() => changeStatus(detail, 'disable')}
                      >
                        Deaktivieren
                      </button>
                    ) : null}
                    {detail.status === 'disabled' ? (
                      <button disabled={busy} onClick={() => changeStatus(detail, 'enable')}>
                        Aktivieren
                      </button>
                    ) : null}
                    {detail.origin === 'own' && detail.status !== 'archived' ? (
                      <button disabled={busy} onClick={() => changeStatus(detail, 'archive')}>
                        Archivieren
                      </button>
                    ) : null}
                    {detail.origin === 'own' && detail.status === 'archived' ? (
                      <button disabled={busy} onClick={() => changeStatus(detail, 'restore')}>
                        Aus Archiv holen (deaktiviert)
                      </button>
                    ) : null}
                  </div>
                  <section className="skill-section">
                    <h4>Kompatibilität und Verwendung</h4>
                    <p>{compatibilitySummary(detail)}</p>
                    <p className="skill-hint">
                      Anbieterunabhängig nutzbar. Skills sind Text und ändern keine Rollen oder
                      Rechte. Geeignete aktive Mitarbeiter:
                    </p>
                    {suitable.length ? (
                      <ul>
                        {suitable.map((name) => (
                          <li key={name}>{name}</li>
                        ))}
                      </ul>
                    ) : (
                      <p>Kein aktives Profil erfüllt die Anforderungen.</p>
                    )}
                  </section>
                  <section className="skill-section">
                    <h4>Vorschau des tatsächlichen Inhalts</h4>
                    <MarkdownPreview text={detail.body} />
                    <details>
                      <summary>SKILL.md anzeigen</summary>
                      <pre className="skill-file">
                        {buildSkillText(
                          skillData.parse({
                            id: detail.id,
                            name: detail.name,
                            description: detail.description,
                            version: detail.version,
                            keywords: detail.keywords,
                            ...(detail.category !== undefined ? { category: detail.category } : {}),
                            ...(detail.purpose !== undefined ? { purpose: detail.purpose } : {}),
                            ...(detail.scope !== undefined ? { scope: detail.scope } : {}),
                            ...(detail.project !== undefined ? { project: detail.project } : {}),
                            ...(detail.compatibility !== undefined
                              ? { compatibility: detail.compatibility }
                              : {}),
                            body: detail.body,
                          }),
                        )}
                      </pre>
                    </details>
                  </section>
                  <section className="skill-section">
                    <h4>Versionsverlauf</h4>
                    {history.length ? (
                      <table className="skill-history">
                        <thead>
                          <tr>
                            <th>Version</th>
                            <th>Zeit</th>
                            <th>Grund</th>
                            <th>Fassung</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {history.map((item) => (
                            <tr key={item.revision + ':' + item.savedAt}>
                              <td>v{item.version}</td>
                              <td>{stamp(item.savedAt)}</td>
                              <td>
                                {item.reason === 'save'
                                  ? 'Gespeichert'
                                  : item.reason === 'restore'
                                    ? 'Wiederhergestellt'
                                    : 'Import'}
                              </td>
                              <td>{item.revision.slice(0, 12)}</td>
                              <td>
                                {canManageOwn && item.revision !== detail.revision ? (
                                  <button
                                    disabled={busy}
                                    onClick={() => restoreVersion(detail, item)}
                                  >
                                    Wiederherstellen
                                  </button>
                                ) : null}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p>Keine früheren Versionen vorhanden.</p>
                    )}
                  </section>
                </>
              ) : (
                <p>
                  Skill aus der Liste wählen oder einen neuen Skill anlegen. Eigene Skills liegen
                  getrennt von den installierten Programmdateien im Profilordner.
                </p>
              )}
            </div>
          </div>
        </>
      ) : (
        <div className="skill-transfer">
          <section className="skill-section">
            <h3>Export</h3>
            <p className="skill-hint">
              Einzelne Skills als SKILL.md mit allen Metadaten. Mehrere Skills als Paket im
              J11-Format (nexus-exchange, nur Basisfelder). Keine privaten Entwürfe, Chats oder
              Zugangsschlüssel.
            </p>
            <div className="skill-export-list">
              {view.skills.map((skill) => (
                <label key={skill.id + ':' + skill.origin + ':' + skill.status} className="manualChoice">
                  <input
                    type="checkbox"
                    checked={exportSelection.includes(skill.id)}
                    onChange={(event) =>
                      setExportSelection(
                        event.target.checked
                          ? [...exportSelection, skill.id]
                          : exportSelection.filter((id) => id !== skill.id),
                      )
                    }
                  />
                  <span className="skill-badge">{skill.origin === 'own' ? 'Eigen' : 'Mitgeliefert'}</span>
                  {skill.name} · v{skill.version} ({skill.id})
                  {skill.status !== 'active' ? ' · ' + skill.status : ''}
                </label>
              ))}
            </div>
            <div className="skill-actions">
              <button
                disabled={busy || exportSelection.length !== 1}
                onClick={() => exportNow('skill')}
              >
                Einzel-Export (SKILL.md)
              </button>
              <button
                disabled={busy || exportSelection.length < 1}
                onClick={() => exportNow('package')}
              >
                Paket vorbereiten (J11-kompatibel)
              </button>
              {exportText ? (
                <>
                  <button onClick={downloadExport}>Herunterladen</button>
                  <button
                    onClick={() =>
                      void navigator.clipboard
                        .writeText(exportText)
                        .then(() => setNotice('Export in die Zwischenablage kopiert.'))
                        .catch(() => setError('Kopieren nicht möglich. Text markieren und kopieren.'))
                    }
                  >
                    Kopieren
                  </button>
                </>
              ) : null}
            </div>
            {exportText ? (
              <textarea
                className="skill-export-text"
                readOnly
                value={exportText}
                rows={7}
                aria-label="Exportvorschau"
              />
            ) : null}
          </section>
          <section className="skill-section">
            <h3>Import mit Vorschau</h3>
            <p className="skill-hint">
              Akzeptiert einzelne SKILL.md-Dateien und J11-Pakete (nexus-exchange). Inhalte werden
              geprüft und nie ausgeführt. Neue oder übernommene Skills bleiben deaktiviert.
              Doppelte Kennungen werden erkannt, Versionskonflikte angezeigt.
            </p>
            <input
              type="file"
              accept=".md,.json,.SKILL.md,text/markdown,application/json"
              onChange={(event) => void pickImportFile(event.target.files?.[0])}
            />
            <textarea
              value={importText}
              rows={6}
              onChange={(event) => {
                setImportText(event.target.value)
                setPreview(undefined)
              }}
              placeholder="Inhalt einer SKILL.md oder eines J11-Pakets einfügen"
              aria-label="Importinhalt"
            />
            <div className="skill-actions">
              <button disabled={busy || !importText.trim()} onClick={importPreview}>
                Vorschau prüfen
              </button>
              {preview ? (
                <button className="new" disabled={busy} onClick={importApply}>
                  Auswahl übernehmen
                </button>
              ) : null}
            </div>
            {preview ? (
              <div className="skill-import-preview">
                <p>
                  Format {preview.format}
                  {preview.exportedAt ? ' · exportiert ' + stamp(preview.exportedAt) : ''} · neu{' '}
                  {preview.counts.new} · Duplikat {preview.counts.duplicate} · Konflikt{' '}
                  {preview.counts.conflict}
                </p>
                {preview.notes.map((note) => (
                  <p key={note} className="skill-hint">
                    {note}
                  </p>
                ))}
                {preview.items.map((item) => (
                  <article key={item.id} className={'skill-import-item ' + item.status}>
                    <strong>
                      {item.id} · v{item.version} ·{' '}
                      {item.status === 'new'
                        ? 'Neu'
                        : item.status === 'duplicate'
                          ? 'Duplikat (überspringen)'
                          : 'Konflikt'}
                    </strong>
                    <p>
                      {item.skill.name}: {item.skill.description}
                      {item.note ? ' · ' + item.note : ''}
                    </p>
                    {item.local ? (
                      <p className="skill-hint">
                        Lokal: v{item.local.version} · {item.local.status} ·{' '}
                        {item.local.origin === 'own' ? 'eigener Skill' : 'mitgeliefert'} ·{' '}
                        {item.local.description}
                      </p>
                    ) : null}
                    <details>
                      <summary>Inhalt vergleichen</summary>
                      <div className="skill-compare">
                        {item.local ? (
                          <div>
                            <strong>Lokal</strong>
                            <pre>{item.local.body}</pre>
                          </div>
                        ) : null}
                        <div>
                          <strong>Import</strong>
                          <pre>{item.skill.body}</pre>
                        </div>
                      </div>
                    </details>
                    {item.status === 'new' ? (
                      <label className="manualChoice">
                        <input
                          type="checkbox"
                          checked={decisions[item.id] === 'import'}
                          onChange={(event) =>
                            setDecisions({
                              ...decisions,
                              [item.id]: event.target.checked ? 'import' : 'keep',
                            })
                          }
                        />
                        Als deaktivierten eigenen Skill übernehmen
                      </label>
                    ) : item.status === 'conflict' ? (
                      <div className="skill-checks">
                        <label className="manualChoice">
                          <input
                            type="radio"
                            name={'decision-' + item.id}
                            checked={(decisions[item.id] ?? 'keep') === 'keep'}
                            onChange={() => setDecisions({ ...decisions, [item.id]: 'keep' })}
                          />
                          Lokale Fassung behalten
                        </label>
                        <label className="manualChoice">
                          <input
                            type="radio"
                            name={'decision-' + item.id}
                            disabled={!item.replaceable}
                            checked={decisions[item.id] === 'take'}
                            onChange={() => setDecisions({ ...decisions, [item.id]: 'take' })}
                          />
                          Importierte Fassung übernehmen (bleibt deaktiviert)
                        </label>
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            ) : null}
          </section>
        </div>
      )}
    </dialog>
  )
}
