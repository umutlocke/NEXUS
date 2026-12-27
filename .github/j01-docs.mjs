import { readFileSync, writeFileSync } from 'node:fs'

const insert = (file, top, heading, title, body) => ({
  file,
  anchor: top + '\n\n' + heading,
  replacement: top + '\n\n## ' + title + '\n\n' + body + '\n\n' + heading,
})

const edits = [
  insert(
    'HANDOVER.md',
    '# Übergabe für die gemeinsame Entwicklung',
    '## Arbeitsliste nach Beta 7',
    'J01 · Git-Status lesen',
    'Ausgangspunkt 427f21e. Neues Hauptprozessmodul core/git.ts liest den Status mit fester Git-Argumentliste ohne Shell. Der IPC-Kanal git-status nimmt nur eine registrierte Projekt-ID an; Projects.root prüft Registrierung und Ordneridentität. Im Projektstamm muss .git als Ordner oder Datei liegen, damit auch ein Unterordner eines anderen Repositories abgewiesen wird. GIT_CONFIG_NOSYSTEM, GIT_CONFIG_GLOBAL auf das Nullgerät, GIT_CEILING_DIRECTORIES, GIT_OPTIONAL_LOCKS=0 und --no-optional-locks halten fremde Konfiguration, Netzzugriffe und Indexschreibzugriffe fern; protocol.allow=never und core.fsmonitor=false sperren Transporte und Monitor-Hooks. Porcelain v2 wird mit NUL-Trennung ausgewertet: Branch, Commit, Upstream, Abstand sowie geänderte, umbenannte, ungelöste und neue Einträge. J01 enthält keine Oberfläche und keine Schreibaktionen. Acht neue Tests in tests/git.test.ts decken fehlendes Git, unbekannte IDs, Nicht-Repository, leeres Repository, lokale Änderungen, Umbenennung, Konflikt, Leerzeichen, Unicode und unveränderten Index ab. Build und 175 Tests in 27 Dateien bestanden. Keine Modell- oder Live-Aufrufe. Die Arbeitskopie war ohne Git-Zugang; der Stand wurde über die GitHub-Schnittstelle auf main gesichert. Nächster Schritt ist J02 mit der Git-Ansicht.',
  ),
  insert(
    'UMSETZUNG.md',
    '# Umsetzungsprotokoll',
    '## Übergabe · 63 offene Punkte mit Umsetzung und Abnahmekriterien dokumentieren',
    'J01 · Git-Status lesen',
    'core/git.ts ergänzt den lesenden Statusabruf für registrierte Projekte. Git wird ohne Shell mit fester Argumentliste in einem bereinigten Umgebungsprofil aufgerufen; Porcelain v2 mit NUL-Trennung liefert Branch, Commit, Upstream, Abstand und Einträge (geändert, umbenannt, Konflikt, neu). Fehlende Git-Installation, Ordner ohne eigenes Repository, Besitzerkonflikte, Zeitüberschreitung und zu große Ausgaben liefern klare Fehlermeldungen. Die Projekt-ID wird über Projects.root gegen die registrierte Identität geprüft. Keine Änderung an Dateien, Index oder Netzwerk. Build und 175 Tests in 27 Dateien bestanden, davon 8 neue in tests/git.test.ts. Noch keine Oberfläche; J02 zeigt Branch und Status an.',
  ),
  insert(
    'CHANGELOG.md',
    '# Änderungen',
    '## Übergabe · 63 offene Punkte mit Umsetzung und Abnahmekriterien dokumentieren',
    'Beta J1 · Git-Status registrierter Projekte lesen',
    'Der Hauptprozess kann den lokalen Git-Status eines registrierten Projekts abfragen: Branch, Commit, Upstream-Abstand und Einträge in Index und Arbeitsbaum einschließlich Umbenennungen, Konflikten, Leerzeichen und Unicode. Nur lesende Abfrage ohne Shell, ohne Netzwerk und ohne Änderungen an Dateien oder Index. Die Oberfläche folgt in J02.',
  ),
  insert(
    'ROADMAP.md',
    '# Entwicklungsplan',
    '## Übergabe nach Beta 7',
    'Beta 8 · Git und Zusammenarbeit',
    'J01 liest den lokalen Git-Status registrierter Projekte im Hauptprozess und ist mit acht Tests abgesichert. Als Nächstes folgt J02 mit Git-Ansicht und Diff im Projektfenster. Schreibende Git-Aktionen bleiben bis J04 sowie M01/M02 gesperrt.',
  ),
  insert(
    'SECURITY.md',
    '# Sicherheitsgrenzen',
    '## Beta I3c · Dateianlage und Neustart separat absichern',
    'Beta J1 · Git-Status lesen',
    'Der neue IPC-Kanal git-status akzeptiert nur eine Projekt-ID. Der Hauptprozess löst sie gegen die registrierte Projektliste mit Identitätsprüfung auf und startet Git mit fester Argumentliste ohne Shell (execFile, shell:false). Nur Projekte mit eigenem .git im Stamm werden gelesen; Unterordner eines anderen Repositories werden abgewiesen. Die Umgebung setzt GIT_TERMINAL_PROMPT=0, GIT_OPTIONAL_LOCKS=0, GIT_CONFIG_NOSYSTEM=1, GIT_CONFIG_GLOBAL auf das Nullgerät und GIT_CEILING_DIRECTORIES auf das Elternverzeichnis; -c core.fsmonitor=false, -c protocol.allow=never und --no-optional-locks verhindern Monitor-Hooks, Transporte und Indexschreibzugriffe. Die Ausgabe ist auf 8 MiB und 10 Sekunden begrenzt. Dateien und Index bleiben unverändert; Schreibbefehle folgen erst in J04.',
  ),
  insert(
    'ARCHITECTURE.md',
    '# Architekturentscheidungen',
    '## Beta F1 · Datenbasis für das Dashboard',
    'Beta J1 · Git-Status lesen',
    'Die Git-Logik liegt in einem eigenen Hauptprozessmodul core/git.ts. Projects.root liefert den geprüften Projektstamm zu einer registrierten ID. Der Status wird mit `git status --porcelain=v2 --branch -z --untracked-files=all` gelesen und in shared/project.ts typisiert. Branch, Upstream und Einträge gelangen als Daten über den Kanal git-status zum Renderer. Die Oberfläche nutzt den Kanal ab J02; Prozessaufrufe bleiben allein im Hauptprozess.',
  ),
  {
    file: 'FREEBUFF.md',
    anchor: '| J01 · offen · P0 | Git-Status lesen |',
    replacement: '| J01 · fertig · P0 | Git-Status lesen |',
  },
]

for (const { file, anchor, replacement } of edits) {
  const text = readFileSync(file, 'utf8')
  const parts = text.split(anchor)
  if (parts.length !== 2) throw Error(file + ': Anker nicht eindeutig')
  writeFileSync(file, parts.join(replacement))
  console.log(file + ': aktualisiert')
}
