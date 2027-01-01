import { useState } from 'react'
import { Cleanup } from './cleanup'
import type { ProfileAction, ProfileResult } from '../shared/backup'

const done = { save: 'Sicherung erstellt und geprüft', verify: 'Sicherung ist in Ordnung' }

export function Backup({ active }: { active: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, show] = useState<ProfileResult | null>(null)
  async function run(action: ProfileAction) {
    setBusy(true)
    setError('')
    show(null)
    try {
      show(await window.nexus.profileBackup(action))
    } catch (e) {
      setError(String(e).split('Error: ').pop() || 'Fehler')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="dockInfo backupInfo" role="region" aria-label="Daten und Sicherung">
      <div>
        <strong>Profil sichern</strong>
        <small>
          Aufträge, Chats, Aufgaben, Wissen, Agenten und Rechte. Ohne Projektdateien und Entwürfe.
          Der Inhalt ist nicht verschlüsselt.
        </small>
        <button disabled={busy || active} onClick={() => void run('save')}>
          Jetzt sichern
        </button>
      </div>
      <div>
        <strong>Sicherung prüfen</strong>
        <small>Prüft Vollständigkeit, Prüfsumme, Datenbank und Version. Ändert nichts.</small>
        <button disabled={busy || active} onClick={() => void run('verify')}>
          Sicherung prüfen
        </button>
      </div>
      <div>
        <strong>Getrennt wiederherstellen</strong>
        <small>Legt einen neuen Profilordner an. Das geöffnete Profil bleibt unverändert.</small>
        <button disabled={busy || active} onClick={() => void run('restore')}>
          In neuen Ordner
        </button>
      </div>
      <Cleanup active={active || busy} />
      <div className="providerNote" role="status">
        {active && <small>Zuerst den laufenden Auftrag beenden.</small>}
        {busy && <small>Bitte warten …</small>}
        {error && <small className="stopped">{error}</small>}
        {result && (
          <small className="ok">
            {result.action === 'restore' ? 'Wiederhergestellt' : done[result.action]} · Stand{' '}
            {new Date(result.date).toLocaleString('de-DE')} · NEXUS {result.app}
          </small>
        )}
        {result && <code>{result.path}</code>}
        {result?.action === 'restore' && (
          <small>
            Zum Öffnen NEXUS mit diesem Startparameter aufrufen:{' '}
            <code>--user-data-dir="{result.path}"</code>
          </small>
        )}
      </div>
    </div>
  )
}
