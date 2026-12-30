import { useEffect, useState } from 'react'
import type {
  ChangeDecision,
  ChangeJournalView,
  ChangeList,
  ChangeProposal,
  ChangeSummary,
} from '../shared/changes'
import './change-proposals.css'

const api = window.nexus

const stateLabel: Record<string, string> = {
  open: 'Offen',
  applied: 'Übernommen',
  rejected: 'Abgelehnt',
  undone: 'Zurückgenommen',
  applying: 'Wird übernommen',
  undoing: 'Wird zurückgenommen',
  rolled_back: 'Zurückgerollt',
  recovery_failed: 'Wiederherstellung erforderlich',
  pending: 'Offen',
  accept: 'Angenommen',
  reject: 'Abgelehnt',
}

export function ChangeProposals({
  id,
  writable,
  agents,
}: {
  id: string
  writable: boolean
  agents: { id: string; name: string }[]
}) {
  const [list, setList] = useState<ChangeList>({ groups: [], problems: [] })
  const [selected, setSelected] = useState<ChangeProposal>()
  const [history, setHistory] = useState<ChangeJournalView[]>([])
  const [task, setTask] = useState('')
  const [instruction, setInstruction] = useState('')
  const [agent, setAgent] = useState(agents[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<{ path: string; text: string; rationale: string } | null>(
    null,
  )
  const [showHistory, setShowHistory] = useState(false)

  async function refresh(keep?: string) {
    const next = await api.changeList({ project: id })
    const entries = await api.changeHistory({ project: id })
    setList(next)
    setHistory(entries)
    if (keep) {
      try {
        setSelected(await api.getChangeProposal({ project: id, id: keep }))
      } catch {
        setSelected(undefined)
      }
    }
  }

  useEffect(() => {
    let live = true
    void (async () => {
      try {
        const next = await api.changeList({ project: id })
        const entries = await api.changeHistory({ project: id })
        if (!live) return
        setList(next)
        setHistory(entries)
        setSelected(undefined)
        setEditing(null)
        setError('')
      } catch (e) {
        if (live) setError((e as Error).message)
      }
    })()
    return () => {
      live = false
    }
  }, [id])

  useEffect(() => {
    if (!agents.some((a) => a.id === agent)) setAgent(agents[0]?.id ?? '')
  }, [agents, agent])

  async function run(fn: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await fn()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function openProposal(key: string) {
    await run(async () => {
      setEditing(null)
      setSelected(await api.getChangeProposal({ project: id, id: key }))
    })
  }

  function createProposal() {
    if (!task.trim() || !instruction.trim() || !agent) return
    void run(async () => {
      const created = await api.startChangeProposal({
        project: id,
        agent,
        task: task.trim(),
        instruction: instruction.trim(),
      })
      setTask('')
      setInstruction('')
      setSelected(created)
      await refresh(created.id)
    })
  }

  function decide(key: string, path: string, decision: ChangeDecision) {
    void run(async () => {
      setSelected(await api.decideChangeFile({ project: id, id: key, path, decision }))
      await refresh(key)
    })
  }

  function decideAll(key: string, decision: 'accept' | 'reject') {
    void run(async () => {
      setSelected(await api.decideChangeProposal({ project: id, id: key, decision }))
      await refresh(key)
    })
  }

  function toggleHunk(proposal: ChangeProposal, path: string, index: number) {
    const file = proposal.files.find((f) => f.path === path)
    if (!file) return
    const current = file.selectedHunks ?? file.hunks.map((h) => h.index)
    const next = current.includes(index)
      ? current.filter((x) => x !== index)
      : [...current, index].sort((a, b) => a - b)
    if (!next.length) {
      setError('Mindestens einen Änderungsblock auswählen oder die Datei ablehnen.')
      return
    }
    void run(async () => {
      setSelected(
        await api.selectChangeHunks({
          project: id,
          id: proposal.id,
          path,
          hunks: next.length === file.hunks.length ? null : next,
        }),
      )
      await refresh(proposal.id)
    })
  }

  function saveEdit(proposal: ChangeProposal) {
    if (!editing) return
    void run(async () => {
      setSelected(
        await api.editChangeFile({
          project: id,
          id: proposal.id,
          path: editing.path,
          text: editing.text,
          rationale: editing.rationale,
        }),
      )
      setEditing(null)
      await refresh(proposal.id)
    })
  }

  function applyProposal(proposal: ChangeProposal) {
    if (!writable) return
    setApplying(true)
    setError('')
    void (async () => {
      try {
        const result = await api.applyChangeProposal({ project: id, id: proposal.id })
        setSelected(result.proposal)
        await refresh(proposal.id)
      } catch (e) {
        setError((e as Error).message)
        await refresh(proposal.id).catch(() => {})
      } finally {
        setApplying(false)
      }
    })()
  }

  function cancelApply() {
    void api.cancelChangeApply({ project: id }).catch((e) => setError((e as Error).message))
  }

  function undo(operation?: string) {
    void run(async () => {
      const result = await api.undoChangeOperation({ project: id, operation })
      if (result.proposal) setSelected(result.proposal)
      await refresh(result.proposal?.id)
    })
  }

  function recover() {
    void run(async () => {
      const reports = await api.recoverChanges({ project: id })
      const failed = reports.find((r) => r.state === 'recovery_failed')
      if (failed) setError('Wiederherstellung fehlgeschlagen: ' + (failed.error ?? 'Unbekannt'))
      await refresh(selected?.id)
    })
  }

  const summary = (item: ChangeSummary) => (
    <button
      key={item.id}
      className={selected?.id === item.id ? 'cp-item selected' : 'cp-item'}
      disabled={busy}
      onClick={() => void openProposal(item.id)}
    >
      <span>
        <b>{item.task}</b>
        <small>
          {item.agentName} · {item.fileCount} Dateien
          {item.newFiles ? ` · ${item.newFiles} neu` : ''} · +{item.added} / -{item.removed}
        </small>
      </span>
      <em>{stateLabel[item.state] ?? item.state}</em>
      {item.warningCount > 0 && <i>{item.warningCount} Hinweis(e)</i>}
    </button>
  )

  const pendingRecovery = history.some((h) => h.state === 'recovery_failed')
  const selectable = selected?.state === 'open'

  return (
    <div className="changeProposals">
      <div className="cp-scroll">
        <div className="cp-head">
          <div>
            <b>Mehrdatei-Vorschläge</b>
            <small>
              Vorschläge werden erst nach Prüfung und Ihrer Freigabe geschrieben. Keine Commits,
              keine Pushes, keine automatische Ausführung von Code.
            </small>
          </div>
          <button onClick={() => setShowHistory(!showHistory)}>
            {showHistory ? 'Vorschläge anzeigen' : `Verlauf (${history.length})`}
          </button>
        </div>
        {error && (
          <p className="cp-error" role="alert">
            {error}
          </p>
        )}
        {list.problems.map((problem) => (
          <p className="cp-error" key={problem.file}>
            {problem.file}: {problem.message}
          </p>
        ))}
        {pendingRecovery && (
          <p className="cp-warn">
            Eine unterbrochene Übernahme oder Rücknahme wartet auf Wiederherstellung.{' '}
            <button disabled={busy} onClick={recover}>
              Wiederherstellung erneut versuchen
            </button>
          </p>
        )}
        {showHistory ? (
          <section className="cp-history">
            <b>Rücknahmejournal</b>
            {!history.length && <small>Noch keine Übernahme dokumentiert.</small>}
            {history.map((entry) => (
              <div className="cp-card" key={entry.operation}>
                <div className="cp-head">
                  <div>
                    <b>{entry.task}</b>
                    <small>
                      {entry.agentName} · Vorgang {entry.operation.slice(0, 8)} ·{' '}
                      {stateLabel[entry.state] ?? entry.state}
                    </small>
                  </div>
                  {entry.undoable && writable && (
                    <button disabled={busy} onClick={() => undo(entry.operation)}>
                      Gruppe zurücknehmen
                    </button>
                  )}
                  {entry.state === 'recovery_failed' && (
                    <button disabled={busy} onClick={recover}>
                      Wiederherstellung erneut versuchen
                    </button>
                  )}
                </div>
                {entry.error && <p className="cp-error">{entry.error}</p>}
                <ul className="cp-journal-files">
                  {entry.files.map((file) => (
                    <li key={file.path}>
                      <span className={file.kind === 'create' ? 'cp-badge new' : 'cp-badge'}>
                        {file.kind === 'create' ? 'Neu' : 'Bestehend'}
                      </span>{' '}
                      {file.path}{' '}
                      <small>
                        +{file.added} / -{file.removed}
                      </small>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ) : (
          <>
            <section className="cp-card cp-new">
              <b>Entwicklungsauftrag</b>
              {!writable && <small>Projekt zuerst freischalten, um Vorschläge zu starten.</small>}
              {writable && !agents.length && (
                <small>
                  Keine aktive Position vorhanden. Zuerst Agenten und Rechte einrichten.
                </small>
              )}
              <label>
                Aufgabe
                <input
                  aria-label="Aufgabe für Mehrdatei-Vorschlag"
                  value={task}
                  maxLength={200}
                  disabled={busy || applying || !writable}
                  placeholder="Kurzer Aufgabentitel"
                  onChange={(e) => setTask(e.target.value)}
                />
              </label>
              <label>
                Auftrag
                <textarea
                  aria-label="Entwicklungsauftrag"
                  value={instruction}
                  maxLength={4000}
                  disabled={busy || applying || !writable}
                  placeholder="Was soll geändert werden und warum?"
                  onChange={(e) => setInstruction(e.target.value)}
                />
              </label>
              <div className="cp-row">
                <label>
                  Agent
                  <select
                    aria-label="Agent für Mehrdatei-Vorschlag"
                    value={agent}
                    disabled={busy || applying || !writable || !agents.length}
                    onChange={(e) => setAgent(e.target.value)}
                  >
                    <option value="">Agent wählen</option>
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="primary"
                  disabled={
                    busy || applying || !writable || !task.trim() || !instruction.trim() || !agent
                  }
                  onClick={createProposal}
                >
                  {busy ? 'Wird geprüft …' : 'Vorschlag erstellen'}
                </button>
              </div>
              <small>
                Zuerst wird nur die Dateiliste an das Profil gesendet und freigegeben. Danach werden
                die ausgewählten Inhalte nach erneuter Freigabe als Vorschlag erzeugt. Das Projekt
                bleibt dabei unverändert.
              </small>
            </section>

            {!!list.groups.length && (
              <section>
                <b>Nach Aufgabe und Agent gruppiert</b>
                {list.groups.map((group) => (
                  <div className="cp-group" key={group.task + '\0' + group.agent}>
                    <small>
                      {group.task} · {group.agentName}
                    </small>
                    {group.proposals.map(summary)}
                  </div>
                ))}
              </section>
            )}
            {!list.groups.length && <small>Noch keine Mehrdatei-Vorschläge.</small>}

            {selected && (
              <section className="cp-card cp-detail">
                <div className="cp-head">
                  <div>
                    <b>{selected.task}</b>
                    <small>
                      {selected.agentName} · {selected.files.length} Datei(en) · +{selected.added} /
                      -{selected.removed} · {Math.ceil(selected.totalBytes / 1024)} KiB ·{' '}
                      {stateLabel[selected.state] ?? selected.state}
                    </small>
                  </div>
                  <div className="cp-row">
                    {selectable && (
                      <>
                        <button
                          disabled={busy || applying}
                          onClick={() => decideAll(selected.id, 'accept')}
                        >
                          Gesamten Vorschlag annehmen
                        </button>
                        <button
                          disabled={busy || applying}
                          onClick={() => decideAll(selected.id, 'reject')}
                        >
                          Gesamten Vorschlag ablehnen
                        </button>
                      </>
                    )}
                    {(selected.state === 'rejected' || selected.state === 'undone') && (
                      <button
                        disabled={busy || applying}
                        onClick={() =>
                          run(async () => {
                            setSelected(
                              await api.reopenChangeProposal({ project: id, id: selected.id }),
                            )
                            await refresh(selected.id)
                          })
                        }
                      >
                        Erneut bearbeiten
                      </button>
                    )}
                    {selectable && writable && (
                      <button
                        className="primary"
                        disabled={busy || applying}
                        onClick={() => applyProposal(selected)}
                      >
                        {applying ? 'Übernahme läuft …' : 'Ausgewählte Änderungen übernehmen'}
                      </button>
                    )}
                    {applying && <button onClick={cancelApply}>Übernahme abbrechen</button>}
                  </div>
                </div>
                <p className="cp-instruction">{selected.instruction}</p>
                {selected.warnings.map((warning, index) => (
                  <p
                    className={
                      warning.code === 'dependency' || warning.code === 'external'
                        ? 'cp-warn'
                        : 'cp-error'
                    }
                    key={warning.code + index + warning.message}
                  >
                    {warning.message}
                  </p>
                ))}
                {!!selected.dependencies.length && (
                  <small>
                    Abhängigkeiten:{' '}
                    {selected.dependencies
                      .map(
                        (dep) => `${dep.from} → ${dep.to}${dep.required ? ' (erforderlich)' : ''}`,
                      )
                      .join('; ')}
                  </small>
                )}
                {selected.files.map((file) => {
                  const selectedHunks = file.selectedHunks ?? file.hunks.map((hunk) => hunk.index)
                  return (
                    <article className="cp-file" key={file.path}>
                      <div className="cp-head">
                        <div>
                          <b>
                            <span className={file.kind === 'create' ? 'cp-badge new' : 'cp-badge'}>
                              {file.kind === 'create' ? 'Neu' : 'Bestehend'}
                            </span>{' '}
                            {file.path}
                          </b>
                          <small>
                            {stateLabel[file.decision] ?? file.decision} · +{file.added} / -
                            {file.removed}
                          </small>
                        </div>
                        {selectable && (
                          <div className="cp-row">
                            <button
                              disabled={busy || applying}
                              onClick={() => decide(selected.id, file.path, 'accept')}
                            >
                              Datei annehmen
                            </button>
                            <button
                              disabled={busy || applying}
                              onClick={() => decide(selected.id, file.path, 'reject')}
                            >
                              Datei ablehnen
                            </button>
                            <button
                              disabled={busy || applying}
                              onClick={() =>
                                setEditing(
                                  editing?.path === file.path
                                    ? null
                                    : {
                                        path: file.path,
                                        text: file.proposedText,
                                        rationale: file.rationale,
                                      },
                                )
                              }
                            >
                              {editing?.path === file.path ? 'Bearbeitung schließen' : 'Bearbeiten'}
                            </button>
                          </div>
                        )}
                      </div>
                      <p className="cp-reason">Begründung: {file.rationale}</p>
                      {editing?.path === file.path && (
                        <div className="cp-edit">
                          <label>
                            Vorgeschlagener Inhalt
                            <textarea
                              aria-label={'Vorgeschlagener Inhalt ' + file.path}
                              value={editing.text}
                              disabled={busy}
                              onChange={(e) => setEditing({ ...editing, text: e.target.value })}
                            />
                          </label>
                          <label>
                            Begründung
                            <input
                              aria-label={'Begründung ' + file.path}
                              value={editing.rationale}
                              maxLength={2000}
                              disabled={busy}
                              onChange={(e) =>
                                setEditing({ ...editing, rationale: e.target.value })
                              }
                            />
                          </label>
                          <div className="cp-row">
                            <button
                              className="primary"
                              disabled={busy || !editing.text || !editing.rationale.trim()}
                              onClick={() => saveEdit(selected)}
                            >
                              Änderung speichern
                            </button>
                            <button disabled={busy} onClick={() => setEditing(null)}>
                              Verwerfen
                            </button>
                          </div>
                        </div>
                      )}
                      <div className="cp-diff" aria-label={'Diff ' + file.path}>
                        {file.hunks.map((hunk) => (
                          <div className="cp-hunk" key={hunk.index}>
                            {selectable && (
                              <label className="cp-hunk-head">
                                <input
                                  type="checkbox"
                                  checked={selectedHunks.includes(hunk.index)}
                                  disabled={busy || applying}
                                  onChange={() => toggleHunk(selected, file.path, hunk.index)}
                                />
                                Block {hunk.index + 1} · -{hunk.oldCount} / +{hunk.newCount}
                              </label>
                            )}
                            <pre>
                              {hunk.removed.map((line, index) => (
                                <span className="del" key={'r' + index}>
                                  - {line.replace(/\r?\n$/, '')}
                                  {'\n'}
                                </span>
                              ))}
                              {hunk.added.map((line, index) => (
                                <span className="add" key={'a' + index}>
                                  + {line.replace(/\r?\n$/, '')}
                                  {'\n'}
                                </span>
                              ))}
                            </pre>
                          </div>
                        ))}
                        {!file.hunks.length && <small>Keine Textänderung.</small>}
                      </div>
                    </article>
                  )
                })}
                {selected.operation && (
                  <small>
                    Vorgang {selected.operation.slice(0, 8)} · Rücknahme über den Verlauf möglich.
                  </small>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  )
}
