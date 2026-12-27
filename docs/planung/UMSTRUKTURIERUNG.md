# Umstrukturierung des Repositorys

Ausgangspunkt `a87c844`. Ziel ist eine übersichtliche Ablage ohne Änderung am Verhalten der App. Vorher bekannte Fehler stehen in den [offenen Punkten](../reviews/BETA8-OFFENE-PUNKTE.md).

## Plan

| Teilphase | Inhalt | Prüfung |
|---|---|---|
| S1 | Ausgangsstand messen, offene Punkte und Plan festhalten | Build, Tests, Oberflächentests |
| S2 | Dokumentation mit `git mv` nach `docs/`, Links anpassen | Build, Tests, Linkprüfung |
| S3 | Vorschaubild nach `assets/screenshots/` | Build, Tests, Linkprüfung |
| S4 | Projektübersicht, CLAUDE.md, gemeinsame Regeln und Aufgabenliste | Build, Tests, Linkprüfung |
| S5 | `.gitignore` ergänzen, Repository auf private Daten prüfen | Build, Tests, Abgleich mit versionierten Dateien |
| S6 | Gesamtprüfung und Bericht | Build, Tests, Oberflächentests |

## Zielstruktur

```text
NEXUS/
├── AGENTS.md  CLAUDE.md  README.md  CHANGELOG.md  SECURITY.md
├── NEXUS.cmd  package.json  electron-builder.yml  tsconfig.json  index.html
├── core/  shared/  ui/  skills/  tests/
├── assets/
│   └── screenshots/
└── docs/
    ├── README.md          Projektübersicht
    ├── planung/           Zielbild, Entwicklungsplan, Umstrukturierung
    ├── entwicklung/       Architektur, Protokoll, Übergabe
    ├── beta/              Anleitungen je Beta
    ├── reviews/           offene Befunde aus Prüfungen
    └── ki-agenten/        gemeinsame Aufgabenliste, Starttext
```

## Bewusst unverändert

- `core/`, `shared/`, `ui/`, `skills/` und `tests/` bleiben im Hauptverzeichnis. TypeScript-Build, Electron-Einstieg, Paketbau und GitHub-Workflow hängen an diesen Pfaden. Ein Umzug brächte keinen Nutzen und würde die offenen Korrekturen R1 bis R7 mit Konflikten belasten.
- `NEXUS.cmd` wechselt beim Start in den eigenen Ordner und muss neben `package.json` liegen.
- Dateinamen bleiben gleich, damit bisherige Aufträge und Protokolle verständlich bleiben.
- Historische Einträge in Protokollen werden inhaltlich nicht umgeschrieben. Nur ihre Links werden angepasst.

## Protokoll

Prüfung je Teilphase, sofern nicht anders angegeben: Build bestanden, 207 Tests in 29 Dateien bestanden, kein defekter relativer Link.

- **S1** Ausgangsstand gemessen, offene Punkte und Plan angelegt.
- **S2** Elf Dokumente nach `docs/` verschoben, 45 Links in Markdown-Dateien angepasst. Code, Tests, Skripte und Workflow verweisen auf keines dieser Dokumente.
- **S3** Vorschaubild nach `assets/screenshots/` verschoben, ein Link in README.md angepasst. Weitere Bilder oder Icons enthält das Repository nicht. Der Paketbau nutzt das Standard-Icon von Electron.
- **S4** [Projektübersicht](../README.md) und [CLAUDE.md](../../CLAUDE.md) angelegt. AGENTS.md nennt nun alle gemeinsamen Dokumente und FREEBUFF.md als einzige Aufgabenliste. Veraltete Verweise auf J01 korrigiert. Der Starttext enthält jetzt den Platzhalter `KENNUNG`.
- **S5** `.gitignore` um Schlüsseldateien, `.npmrc`, weitere Datenbanken, Installationspakete, lokale Agenteneinstellungen, Editor- und Temporärdateien ergänzt. Alle bisherigen Einträge bleiben. Keine versionierte Datei wird dadurch ignoriert. In allen Ständen der Historie fanden sich keine Datenbanken, Protokolle, Pakete oder `.env`-Dateien und keine Treffer für gängige Schlüsselformate. Diese Mustersuche ersetzt keine vollständige Sicherheitsprüfung.
