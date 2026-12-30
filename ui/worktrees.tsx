import { useEffect, useState } from 'react'
import { GitBranch, GitCompare, RefreshCw, Trash2 } from 'lucide-react'
import type {
  Worktree,
  WorktreeCompare,
  WorktreeRemovePreview,
  WorktreeState,
} from '../shared/worktrees'
import { lineClass } from './git-tab'
const api = window.nexus
const stateText: Record<WorktreeState, string> = {
  active: 'Aktiv',
  creating: 'Wird angelegt',
  removing: 'Wird entfernt',
  aborted: 'Abgebrochen · nicht automatisch gelöscht',
  changed: 'Verändert oder ungültig · nicht automatisch gelöscht',
}
const kindText: Record<string, string> = {
  changed: 'geändert',
  renamed: 'umbenannt',
  untracked: 'neu',
  unmerged: 'Konflikt',
}
export function WorktreesTab({
  id,
  writable,
  agents,
}: {
  id: string
  writable: boolean
  agents: { id: string; name: string }[]
}) {
  const [worktrees, setWorktrees] = useState<Worktree[]>([])
  const [error, warn] = useState('')
  const [notice, note] = useState('')
  const [busy, wait] = useState(false)
  const [agent, pick] = useState('')
  const [task, describe] = useState('')
  const [branch, name] = useState('')
  const [createConfirm, setCreateConfirm] = useState(false)
  const [compareFrom, setCompareFrom] = useState('')
  const [compareTo, setCompareTo] = useState('')
  const [comparison, setComparison] = useState<WorktreeCompare>()
  const [compareConfirm, setCompareConfirm] = useState(false)
  const [removal, setRemoval] = useState<WorktreeRemovePreview>()

  async function run(fn: () => Promise<void>) {
    if (busy) return
    wait(true)
    warn('')
    note('')
    try {
      await fn()
    } catch (e) {
      warn((e as Error).message)
    } finally {
      wait(false)
    }
  }
  function applyList(list: Worktree[]) {
    setWorktrees(list)
    const ids = list.filter((item) => item.state === 'active').map((item) => item.id)
    setCompareFrom((current) => (ids.includes(current) ? current : (ids[0] ?? '')))
    setCompareTo((current) =>
      current === '' || (ids.includes(current) && current !== compareFrom) ? current : '',
    )
    setComparison(undefined)
    setCompareConfirm(false)
    setRemoval(undefined)
  }
  useEffect(() => {
    void run(async () => {
      applyList(await api.worktreeList(id))
    })
  }, [id])

  async function load() {
    applyList(await api.worktreeList(id))
  }
  async function create() {
    if (busy || !writable) return
    await run(async () => {
      const list = await api.worktreeCreate({
        project: id,
        agent,
        branch: branch.trim(),
        task: task.trim(),
      })
      applyList(list)
      setCreateConfirm(false)
      pick('')
      describe('')
      name('')
      note('Worktree angelegt und dem Agenten zugeordnet.')
    })
  }
  async function compare() {
    if (busy || !compareFrom || compareTo === compareFrom) return
    await run(async () => {
      const result = await api.worktreeCompare({
        project: id,
        from: compareFrom,
        to: compareTo === '' ? null : compareTo,
      })
      setComparison(result)
      setCompareConfirm(false)
      setRemoval(undefined)
    })
  }
  async function adopt() {
    if (busy || !writable || !comparison?.ready) return
    await run(async () => {
      const result = await api.worktreeAdopt({ project: id, reference: comparison.reference })
      applyList(result.worktrees)
      note(
        'Übernommen als Commit ' +
          result.commit.slice(0, 8) +
          (result.branch ? ' in ' + result.branch : ' in den Hauptstand') +
          '. Der Quell-Worktree und sein Branch bleiben erhalten.',
      )
    })
  }
  async function prepareRemove(target: Worktree) {
    if (busy || !writable) return
    await run(async () => {
      const preview = await api.worktreeRemovePreview({ project: id, id: target.id })
      setRemoval(preview)
      setCompareConfirm(false)
    })
  }
  async function remove() {
    if (busy || !writable || !removal) return
    const preview = removal
    setRemoval(undefined)
    await run(async () => {
      const result = await api.worktreeRemove({
        project: id,
        id: preview.id,
        reference: preview.reference,
      })
      applyList(result.worktrees)
      note('Worktree entfernt. Der Branch ' + preview.branch + ' bleibt erhalten.')
    })
  }

  const active = worktrees.filter((item) => item.state === 'active')
  const selectedAgent = agents.find((item) => item.id === agent)
  const targetName =
    comparison?.to.kind === 'project' ? 'Hauptstand' : (comparison?.to.branch ?? 'Worktree')
  return (
    <div className="git worktrees">
      <div className="bar">
        <b>Worktrees</b>
        <button title="Worktrees aktualisieren" disabled={busy} onClick={() => void run(load)}>
          <RefreshCw />
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {notice && <small role="status">{notice}</small>}
      {!writable && (
        <small>
          Schreibgeschützt: Anlegen, Übernehmen und Entfernen zuerst mit „Bearbeiten erlauben“
          freischalten.
        </small>
      )}
      <section>
        <small>Anlegen</small>
        <label>
          Agent
          <select
            aria-label="Agent für Worktree"
            value={agent}
            disabled={busy || !writable}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">Agent wählen</option>
            {agents.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Aufgabe
          <input
            aria-label="Aufgabe für Worktree"
            value={task}
            maxLength={200}
            disabled={busy || !writable}
            placeholder="Kurzer Auftrag"
            onChange={(e) => describe(e.target.value)}
          />
        </label>
        <label>
          Branch
          <input
            aria-label="Branch für Worktree"
            value={branch}
            maxLength={200}
            disabled={busy || !writable}
            placeholder="z. B. agent/aufgabe"
            spellCheck={false}
            onChange={(e) => name(e.target.value)}
          />
        </label>
        {!createConfirm ? (
          <button
            disabled={busy || !writable || !agent || task.trim().length < 3 || !branch.trim()}
            onClick={() => setCreateConfirm(true)}
          >
            Worktree anlegen
          </button>
        ) : (
          <div className="confirm" role="group" aria-label="Worktree anlegen bestätigen">
            <small>
              Neben dem Projektordner wird ein eigener Arbeitsordner mit neuem Branch angelegt.
              Branch <code>{branch.trim()}</code> für <b>{selectedAgent?.name ?? 'Agent'}</b>:{' '}
              {task.trim()}
            </small>
            <div className="bar">
              <button
                className="primary"
                disabled={busy || !writable}
                onClick={() => void create()}
              >
                Jetzt anlegen
              </button>
              <button disabled={busy} onClick={() => setCreateConfirm(false)}>
                Abbrechen
              </button>
            </div>
          </div>
        )}
      </section>
      <section>
        <small>Eigene Worktrees</small>
        {!worktrees.length && <small>Keine Worktrees für dieses Projekt.</small>}
        {worktrees.map((item) => (
          <article className="worktree" key={item.id}>
            <div className="bar">
              <GitBranch />
              <b>{item.branch}</b>
              <small>{stateText[item.state]}</small>
            </div>
            <small>
              {item.agentName} · {item.task}
            </small>
            <code title={item.path}>{item.path}</code>
            {item.error && <small className="warnText">{item.error}</small>}
            {item.files.length ? (
              <ul>
                {item.files.map((file) => (
                  <li key={file.path}>
                    {kindText[file.kind] ?? file.kind}: {file.path}
                  </li>
                ))}
              </ul>
            ) : (
              <small>Keine offenen Änderungen</small>
            )}
            {writable && item.state === 'active' && (
              <button disabled={busy} onClick={() => void prepareRemove(item)}>
                <Trash2 /> Entfernen
              </button>
            )}
          </article>
        ))}
        {removal && (
          <div className="confirm" role="group" aria-label="Worktree entfernen bestätigen">
            <b>Worktree wirklich entfernen?</b>
            <small>
              {removal.agentName} · {removal.task} · Branch {removal.branch}
            </small>
            <code>{removal.path}</code>
            <small>
              Nur dieser eigene, saubere Arbeitsordner wird entfernt. Der Branch bleibt erhalten.
            </small>
            {removal.ignored.length > 0 && (
              <p className="hint" role="alert">
                Git ignoriert hier {removal.ignored.length} Dateien oder Ordner. Sie werden mit
                gelöscht und stehen in keinem Commit: {removal.ignored.slice(0, 10).join(', ')}
                {removal.ignored.length > 10 && ' …'}
              </p>
            )}
            <div className="bar">
              <button
                className="primary"
                disabled={busy || !writable}
                onClick={() => void remove()}
              >
                Jetzt entfernen
              </button>
              <button disabled={busy} onClick={() => setRemoval(undefined)}>
                Abbrechen
              </button>
            </div>
          </div>
        )}
      </section>
      <section>
        <small>Vergleich und Übernahme</small>
        {active.length ? (
          <>
            <label>
              Quelle
              <select
                aria-label="Quell-Worktree"
                value={compareFrom}
                disabled={busy}
                onChange={(e) => {
                  const next = e.target.value
                  setCompareFrom(next)
                  if (next === compareTo) setCompareTo('')
                  setComparison(undefined)
                  setCompareConfirm(false)
                }}
              >
                <option value="">Quelle wählen</option>
                {active.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.branch} · {item.agentName}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Ziel
              <select
                aria-label="Ziel des Vergleichs"
                value={compareTo}
                disabled={busy}
                onChange={(e) => {
                  setCompareTo(e.target.value)
                  setComparison(undefined)
                  setCompareConfirm(false)
                }}
              >
                <option value="">Hauptstand des Projekts</option>
                {active.map((item) => (
                  <option key={item.id} value={item.id} disabled={item.id === compareFrom}>
                    {item.branch} · {item.agentName}
                  </option>
                ))}
              </select>
            </label>
            {compareTo !== '' && compareTo === compareFrom && (
              <small className="warnText">Quelle und Ziel sind gleich.</small>
            )}
            <button
              disabled={busy || !compareFrom || compareTo === compareFrom}
              onClick={() => void compare()}
            >
              <GitCompare /> Vergleichen
            </button>
          </>
        ) : (
          <small>Zuerst einen aktiven Worktree anlegen.</small>
        )}
        {comparison && (
          <div className="compareResult" aria-label="Worktree-Vergleich">
            <div className="bar">
              <b>
                {comparison.from.branch} → {targetName}
              </b>
            </div>
            <small>
              {comparison.from.agentName} · {comparison.from.task}
            </small>
            {comparison.reason && <small className="warnText">{comparison.reason}</small>}
            {!comparison.reason && (
              <small>Konfliktfrei geprüft. Übernahme nach Sichtprüfung möglich.</small>
            )}
            {(comparison.sourceChanges.length > 0 || comparison.targetChanges.length > 0) && (
              <small>
                Offene Dateien · Quelle:{' '}
                {comparison.sourceChanges.map((file) => file.path).join(', ') || 'keine'} · Ziel:{' '}
                {comparison.targetChanges.map((file) => file.path).join(', ') || 'keine'}
              </small>
            )}
            {comparison.files.length > 0 && (
              <ul className="compareFiles">
                {comparison.files.map((file) => (
                  <li key={file.path}>
                    {file.path}
                    {file.binary
                      ? ' · Binärdatei'
                      : ' · +' + file.insertions + ' −' + file.deletions}
                  </li>
                ))}
              </ul>
            )}
            {comparison.text ? (
              <pre className="patch" aria-label="Worktree-Patch">
                {comparison.text
                  .replace(/\n$/, '')
                  .split('\n')
                  .map((line, index) => (
                    <span key={index} className={lineClass(line)}>
                      {line + '\n'}
                    </span>
                  ))}
              </pre>
            ) : (
              <small>{comparison.upToDate ? 'Keine Unterschiede.' : 'Keine Textänderung.'}</small>
            )}
            {comparison.truncated ? <small>Vergleich gekürzt · Grenze 512 KiB</small> : null}
            {!compareConfirm ? (
              <button
                className="primary"
                disabled={busy || !comparison.ready || !writable}
                onClick={() => setCompareConfirm(true)}
              >
                Übernehmen
              </button>
            ) : (
              <div className="confirm" role="group" aria-label="Übernahme bestätigen">
                <small>
                  Änderungen aus <b>{comparison.from.branch}</b> konfliktfrei in{' '}
                  {comparison.to.kind === 'project'
                    ? 'den Hauptstand'
                    : 'den Worktree ' + comparison.to.branch}{' '}
                  übernehmen? Der Quell-Worktree und sein Branch bleiben erhalten.
                </small>
                <div className="bar">
                  <button
                    className="primary"
                    disabled={busy || !writable}
                    onClick={() => void adopt()}
                  >
                    Jetzt übernehmen
                  </button>
                  <button disabled={busy} onClick={() => setCompareConfirm(false)}>
                    Abbrechen
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
