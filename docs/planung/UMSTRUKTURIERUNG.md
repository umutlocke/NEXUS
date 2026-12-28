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
- **S6** Gesamtprüfung und Bericht, siehe unten.
- **S7** Alte lokale Installationspakete nach Zustimmung des Nutzers gelöscht, Bericht aktualisiert.
- **S8** Freebuffs Commit `675ff5e` (R1) per Merge übernommen. Vier Textkonflikte in README.md, CHANGELOG.md, HANDOVER.md und UMSETZUNG.md gelöst, beide Seiten blieben erhalten. Code und Tests stammen unverändert aus `675ff5e`. Build und 209 Tests in 29 Dateien bestanden.
- **S9** Freebuffs Commits `66126a0` bis `2d0f53c` (R2 bis R7) auf dieselbe Weise übernommen. Code und Tests entsprechen `2d0f53c`. Build, 225 Tests in 29 Dateien, zwölf Oberflächentests und der Lasttest bestanden unter Linux. memory-ui startete zunächst nicht, weil das virtuelle Display der Testumgebung fehlte, und bestand danach viermal.

## Bericht

### Verschobene Dateien

| Bisher | Jetzt |
|---|---|
| `PROJECT_SPEC.md` | `docs/planung/PROJECT_SPEC.md` |
| `ROADMAP.md` | `docs/planung/ROADMAP.md` |
| `ARCHITECTURE.md` | `docs/entwicklung/ARCHITECTURE.md` |
| `UMSETZUNG.md` | `docs/entwicklung/UMSETZUNG.md` |
| `HANDOVER.md` | `docs/entwicklung/HANDOVER.md` |
| `BETA.md` | `docs/beta/BETA.md` |
| `BETA5.md` | `docs/beta/BETA5.md` |
| `BETA6.md` | `docs/beta/BETA6.md` |
| `BETA7.md` | `docs/beta/BETA7.md` |
| `FREEBUFF.md` | `docs/ki-agenten/FREEBUFF.md` |
| `FREEBUFF-START.txt` | `docs/ki-agenten/FREEBUFF-START.txt` |
| `Vorschau.png` | `assets/screenshots/Vorschau.png` |

Neu sind `CLAUDE.md`, `docs/README.md`, `docs/planung/UMSTRUKTURIERUNG.md` und `docs/reviews/BETA8-OFFENE-PUNKTE.md`. Versionierte Dateien wurden nicht gelöscht.

### Angepasste Pfade

- 46 relative Links in README.md, CHANGELOG.md und den verschobenen Dokumenten.
- Pfad zur Aufgabenliste im Starttext für Freebuff.
- Importpfade, npm-Skripte, `NEXUS.cmd`, `electron-builder.yml` und der GitHub-Workflow wurden geprüft. Keiner verweist auf eine verschobene Datei. Sie sind gegenüber `a87c844` unverändert, ebenso `core/`, `shared/`, `ui/`, `skills/` und `tests/`.

### Testergebnisse

| Prüfung | Vorher | Nachher |
|---|---|---|
| Build | bestanden | bestanden |
| Vitest | 207 von 207 | 207 von 207 |
| Oberflächentests ohne Modellaufrufe | 12 von 12 | 12 von 12 |
| Lasttest | bestanden | bestanden |
| Probepaket unter Linux | nicht geprüft | gebaut, enthält nur `dist`, `skills`, `package.json` und Abhängigkeiten |

Alle Läufe fanden unter Linux statt. Es gab keine Modellaufrufe. Neue Fehler durch die Umstrukturierung wurden nicht gefunden.

### Gelöschte lokale Dateien

Am 27.12.2026 mit Zustimmung des Nutzers aus `release/` entfernt: die Windows-Installer 0.8.1, 0.8.2 und 0.9.0-beta.1 bis 0.9.0-beta.5 mit ihren `.blockmap`-Dateien. Das sind 14 Dateien mit zusammen 898 MB. Sie waren nie versioniert, die Git-Historie ist nicht betroffen. Beta 6 und Beta 7 bleiben mit ihren `.blockmap`-Dateien erhalten.

### Verbleibende Löschkandidaten

Nur Vorschläge. Vor dem Löschen ist die Zustimmung des Nutzers nötig.

| Kandidat | Grund |
|---|---|
| Lokal `release/builder-debug.yml` | Diagnoseausgabe des Paketbaus |
| `assets/screenshots/Vorschau.png` | Zeigt Version 0.6.3 und sollte durch ein aktuelles Bild ersetzt werden. Die README verwendet es noch. |

Doppelte oder ungenutzte Quelldateien wurden nicht gefunden.

### Verbleibende Punkte

- Von R1 bis R7 ist nur noch die Prüfung von R7 unter Windows und macOS offen, siehe [Aufgabenliste](../ki-agenten/FREEBUFF.md#gegenprüfung-j01-bis-j05). Weitere ältere Befunde stehen in den [offenen Punkten](../reviews/BETA8-OFFENE-PUNKTE.md).
- Windows und macOS wurden nach der Umstrukturierung nicht getestet. Der Paketlauf auf GitHub startet durch diese Änderungen nicht von selbst und lässt sich über **Run workflow** auslösen.
- Offene Branches mit Änderungen an den verschobenen Dokumenten vor der Weiterarbeit auf den neuen Stand bringen. Git ordnet die Umbenennungen in der Regel zu.
- Alte Aufträge, die etwa `FREEBUFF.md` im Hauptverzeichnis nennen, finden den neuen Ort über die Tabelle in AGENTS.md.
- Während der Arbeit war kein direkter Zugriff auf GitHub möglich. Grundlage war der am 27.12.2026 um 23:04 Uhr abgerufene Stand `a87c844`. Vor dem Push erneut abrufen und vergleichen.
