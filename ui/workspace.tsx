import { useEffect, useRef, useState } from 'react'
import {
  FolderOpen,
  Folder,
  FileCode2,
  X,
  ArrowUp,
  RefreshCw,
  Lock,
  LockOpen,
  Undo2,
} from 'lucide-react'
import type { Snapshot } from '../shared/api'
import { labels, local } from '../shared/models'
import type { Project, Entry, Source } from '../shared/project'
import './workspace.css'
const api = window.nexus
function Compare({ before, after }: { before: string; after: string }) {
  const a = before.split('\n'),
    b = after.split('\n')
  let start = 0,
    end = 0
  while (start < Math.min(a.length, b.length) && a[start] === b[start]) start++
  while (end < Math.min(a.length, b.length) - start && a.at(-1 - end) === b.at(-1 - end)) end++
  return (
    <div className="changes">
      {[a, b].map((lines, i) => (
        <div key={i}>
          <strong>
            {i ? 'Vorschlag' : 'Original'} · ab Zeile {start + 1}
          </strong>
          <pre>
            {lines.slice(Math.max(0, start - 3), start).join('\n') + '\n'}
            <mark>{lines.slice(start, lines.length - end).join('\n') || ' '}</mark>
            {'\n' + lines.slice(lines.length - end, lines.length - end + 3).join('\n')}
          </pre>
        </div>
      ))}
    </div>
  )
}
export function Workspace({ close, data }: { close: () => void; data: Snapshot }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [projects, list] = useState<Project[]>([])
  const [id, select] = useState('')
  const project = projects.find((p) => p.id === id)
  const [folder, locate] = useState('')
  const [rows, show] = useState<Entry[]>([])
  const [path, choose] = useState('')
  const [source, read] = useState<Source>()
  const [draft, edit] = useState('')
  const [preview, compare] = useState(false)
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  const [name, rename] = useState('')
  const [instruction, instruct] = useState('')
  const [agent, pick] = useState('')
  const [proposing, send] = useState(false)
  const profiles = data.team.agents.filter((a) => a.state === 'active' && a.position)
  const selected = profiles.find((a) => a.id === agent)
  const dirty = !!source && source.text !== draft
  useEffect(() => {
    if (!dirty) return
    const prevent = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', prevent)
    return () => window.removeEventListener('beforeunload', prevent)
  }, [dirty])
  const discard = () => !dirty || window.confirm('Ungespeicherten Entwurf verwerfen?')
  const exit = () => {
    if (!busy && discard()) close()
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return
    wait(true)
    warn('')
    try {
      await fn()
    } catch (e) {
      warn((e as Error).message)
    } finally {
      wait(false)
    }
  }
  function open(file: string, s?: Source) {
    if (file !== path) {
      instruct('')
      pick('')
    }
    choose(file)
    read(s)
    edit(s?.text ?? '')
    compare(false)
  }
  async function browse(where: string, key = id) {
    const files = key ? await api.entries({ id: key, path: where }) : []
    show(files)
    locate(where)
    rename('')
  }
  async function change(all: Project[], key = all[0]?.id ?? '') {
    list(all)
    select(key)
    open('')
    show([])
    locate('')
    rename('')
    await browse('', key)
  }
  useEffect(() => {
    dialog.current?.showModal()
    void run(async () => change(await api.projects()))
  }, [])
  const child = (part: string) => [folder, part].filter(Boolean).join('/')
  const save = async (undo = false) => {
    if (!source) return
    const s = await api.writeSource({
      id,
      path,
      version: source.version,
      text: undo ? undefined : draft,
    })
    open(path, s)
  }
  return (
    <dialog
      ref={dialog}
      className="workspace"
      aria-label="Projekte"
      onCancel={(e) => {
        e.preventDefault()
        exit()
      }}
    >
      <div className="bar">
        <FolderOpen />
        <h2>Projekte</h2>
        <div className="spacer" />
        <button
          className="primary"
          disabled={busy}
          onClick={() => discard() && void run(async () => change(await api.pickProject()))}
        >
          Ordner öffnen
        </button>
        <button aria-label="Projekte schließen" disabled={busy} onClick={exit}>
          <X />
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!project ? (
        <div className="blank">
          <FolderOpen size={42} />
          <h2>Lokales Projekt öffnen</h2>
          <p>Wähle einen vertrauenswürdigen Ordner. Jedes Projekt startet schreibgeschützt.</p>
        </div>
      ) : (
        <>
          <div className="bar">
            <select
              aria-label="Projektordner"
              value={id}
              disabled={busy}
              onChange={(e) => {
                const key = e.target.value
                if (discard()) void run(() => change(projects, key))
              }}
            >
              {projects.map((p) => (
                <option value={p.id} key={p.id}>
                  {p.root}
                </option>
              ))}
            </select>
            <button
              disabled={busy || dirty}
              onClick={() => void run(async () => list(await api.permitProject(id)))}
            >
              {project.writable ? (
                <>
                  <LockOpen />
                  Sperren
                </>
              ) : (
                <>
                  <Lock />
                  Bearbeiten erlauben
                </>
              )}
            </button>
            <button
              disabled={busy}
              title="Nur aus der Liste entfernen"
              onClick={() => discard() && void run(async () => change(await api.forgetProject(id)))}
            >
              Vergessen
            </button>
          </div>
          <div className="workGrid">
            <div className="tree">
              <div className="bar">
                <button
                  title="Nach oben"
                  disabled={!folder || busy}
                  onClick={() => void run(() => browse(folder.split('/').slice(0, -1).join('/')))}
                >
                  <ArrowUp />
                </button>
                <b title={folder}>{folder || 'Dateien'}</b>
                <button
                  title="Liste aktualisieren"
                  disabled={busy}
                  onClick={() => void run(() => browse(folder))}
                >
                  <RefreshCw />
                </button>
              </div>
              {project.writable && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!name || busy || !discard()) return
                    void run(async () => {
                      if (/[\\/]/.test(name)) throw Error('Nur Dateinamen eingeben.')
                      const file = child(name)
                      open(file, await api.createSource({ id, path: file }))
                      await browse(folder)
                    })
                  }}
                >
                  <input
                    aria-label="Neuer Dateiname"
                    placeholder="Neue Datei"
                    value={name}
                    onChange={(e) => rename(e.target.value)}
                  />
                  <button disabled={busy || !name}>Anlegen</button>
                </form>
              )}
              <div className="scroll">
                {rows.map((item) => {
                  const file = child(item.name)
                  return (
                    <button
                      title={item.name}
                      key={file}
                      className={file === path ? 'selected' : ''}
                      disabled={busy}
                      onClick={() => {
                        if (item.folder) void run(() => browse(file))
                        else if (discard())
                          void run(async () => open(file, await api.source({ id, path: file })))
                      }}
                    >
                      {item.folder ? <Folder /> : <FileCode2 />}
                      <span>{item.name}</span>
                    </button>
                  )
                })}
                {!rows.length && <small>Keine sichtbaren Einträge</small>}
              </div>
            </div>
            <div className="editor">
              {!source ? (
                <div className="blank">
                  <FileCode2 size={40} />
                  <h2>Datei auswählen</h2>
                  <p>UTF-8 · bis 256 KiB · versteckte Dateien ausgeblendet</p>
                </div>
              ) : (
                <>
                  <div className="bar">
                    <b title={path}>
                      {dirty ? '● ' : ''}
                      {path}
                    </b>
                    <button
                      title="Datei neu laden"
                      disabled={busy}
                      onClick={() =>
                        discard() &&
                        void run(async () => open(path, await api.source({ id, path })))
                      }
                    >
                      <RefreshCw />
                    </button>
                    {source.undo && (
                      <button
                        disabled={busy || dirty || !project.writable}
                        onClick={() => void run(() => save(true))}
                      >
                        <Undo2 />
                        Rückgängig
                      </button>
                    )}
                    {dirty && (
                      <button disabled={busy} onClick={() => open(path, source)}>
                        Verwerfen
                      </button>
                    )}
                    {dirty && (
                      <button disabled={busy} onClick={() => compare(!preview)}>
                        {preview ? 'Weiter bearbeiten' : 'Vergleichen'}
                      </button>
                    )}
                    {preview && (
                      <button
                        className="primary"
                        disabled={busy || !project.writable}
                        onClick={() => void run(() => save())}
                      >
                        Änderungen speichern
                      </button>
                    )}
                  </div>
                  {project.writable && !dirty && (
                    <details className="suggestion" open={proposing || undefined}>
                      <summary>Agentenvorschlag</summary>
                      <small>
                        Der gesamte gespeicherte Text (max. 24.000 Zeichen), Dateiname und Auftrag
                        gehen einmal an das Profil. Vorher sensible Inhalte entfernen.{' '}
                        {selected &&
                          !local(selected.provider) &&
                          'Online · kann Kontingent verbrauchen.'}
                      </small>
                      <div className="bar">
                        <select
                          disabled={busy}
                          aria-label="Dateiprofil"
                          value={agent}
                          onChange={(e) => pick(e.target.value)}
                        >
                          <option value="">Profil wählen</option>
                          {profiles.map((a) => (
                            <option
                              key={a.id}
                              value={a.id}
                              disabled={!data.providers[a.provider].ready}
                            >
                              {a.name} · {labels[a.provider]} · {a.model || 'Standard'} ·{' '}
                              {data.providers[a.provider].label}
                            </option>
                          ))}
                        </select>
                        <input
                          aria-label="Änderungsauftrag"
                          disabled={busy}
                          value={instruction}
                          placeholder="Was soll sich ändern?"
                          maxLength={2000}
                          onChange={(e) => instruct(e.target.value)}
                        />
                        {proposing ? (
                          <button onClick={() => void api.stop()}>Vorschlag stoppen</button>
                        ) : (
                          <button
                            disabled={
                              busy ||
                              !selected ||
                              !instruction.trim() ||
                              !!data.active ||
                              source.text.length > 24000
                            }
                            onClick={() =>
                              void run(async () => {
                                send(true)
                                try {
                                  const result = await api.proposeFile({
                                    id,
                                    path,
                                    agent,
                                    instruction,
                                    version: source.version,
                                  })
                                  edit(result)
                                  compare(true)
                                } finally {
                                  send(false)
                                }
                              })
                            }
                          >
                            Vorschlag anfordern
                          </button>
                        )}
                      </div>
                    </details>
                  )}
                  {preview ? (
                    <Compare before={source.text} after={draft} />
                  ) : (
                    <textarea
                      aria-label="Dateiinhalt"
                      wrap="off"
                      spellCheck={false}
                      readOnly={!project.writable || busy}
                      value={draft}
                      onChange={(e) =>
                        edit(
                          source.text.includes('\r\n')
                            ? e.target.value.replace(/\n/g, '\r\n')
                            : e.target.value,
                        )
                      }
                    />
                  )}
                  <small>
                    {project.writable ? 'Bearbeitbar' : 'Schreibgeschützt'} ·{' '}
                    {draft.split('\n').length} Zeilen · UTF-8 ·{' '}
                    {source.text.includes('\r\n') ? 'CRLF' : 'LF'} {dirty ? '· Ungespeichert' : ''}
                  </small>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </dialog>
  )
}
