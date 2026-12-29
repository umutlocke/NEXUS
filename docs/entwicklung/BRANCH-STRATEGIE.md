# Branches, Arbeitskopien und Zusammenführung

Die verbindlichen Regeln stehen in [AGENTS.md](../../AGENTS.md). Hier steht, wie sie praktisch umgesetzt werden. Wer woran arbeitet, steht in der [Koordination](../ki-agenten/KOORDINATION.md).

## Branches

| Branch | Zweck | Wer pusht |
|---|---|---|
| `main` | Geprüfter Hauptstand | Niemand direkt. Änderungen kommen über Pull Requests |
| `codex/…`, `freebuff/…`, `claude/…` | Je ein Aufgabenbranch pro Agent | Nur der zugewiesene Agent |
| `integration/<Datum>` | Zusammenführung mehrerer Aufgabenbranches | Nur der Integrationsverantwortliche |

Ein Aufgabenbranch heißt `<agent>/<kennung>-<thema>`. Für die nächste Kennung entsteht nach der Integration ein neuer Branch vom aktuellen `main`. Fertige Branches bleiben bestehen, bis die Verantwortlichen sie löschen.

Geprüfte Ausgangsstände erhalten einen Tag `basis-<Datum>`. Tags werden nicht verschoben.

## Arbeitskopien

Jeder Agent hat einen eigenen Ordner. Zwei Agenten arbeiten nie im selben.

**Lokale Agenten** nutzen einen Worktree neben dem gemeinsamen Ordner `NEXUS`:

```powershell
git worktree add ../NEXUS-agenten/m07-ressourcen claude/m07-ressourcen
```

Danach im neuen Ordner einmalig `npm ci` ausführen. Der gemeinsame Ordner `NEXUS` bleibt den beiden Entwicklern vorbehalten.

**Externe Agenten** wie Freebuff klonen das Repository und wählen vor der ersten Änderung ihren Branch:

```sh
git fetch origin
git switch freebuff/j09-worktrees
git branch --show-current
```

Zeigt der letzte Befehl einen anderen Namen, nichts ändern und die Abweichung melden.

**Testprofil.** Einen Aufgabenbranch nie mit dem eigenen Nutzerprofil starten. Zwei Branches können dieselbe Schemanummer für verschiedene Tabellen verwenden. Immer einen Testordner angeben:

```powershell
npm run build
npx electron . --user-data-dir="$env:TEMP\nexus-test-m07"
```

## Ablauf einer Teilphase

1. `git fetch origin`, dann den eigenen Branch prüfen.
2. Den kleinsten testbaren Teil umsetzen.
3. `npm run build`, `npm test` und die im Auftrag genannten Oberflächentests ausführen.
4. Die eigene [Übergabedatei](../uebergaben/README.md) ergänzen.
5. Committen und auf den eigenen Branch pushen. Danach `git ls-remote origin <Branch>` mit `git rev-parse HEAD` vergleichen.

Hat `main` neue Commits, mit `git merge origin/main` übernehmen und erneut testen. Veröffentlichte Commits nicht mit Rebase umschreiben.

## Pull Request

Ist die Kennung oder eine abgeschlossene Teilphase fertig, einen Pull Request vom Aufgabenbranch nach `main` öffnen. Kann der Agent das nicht, reicht der gepushte Branch mit dem Vermerk „bereit zur Integration“ in der Übergabedatei. Der Agent führt den Pull Request nicht selbst zusammen.

GitHub Actions prüft jeden Pull Request, der mehr als Dokumentation ändert, auf Windows x64, macOS arm64 und macOS x64.

## Integration

Der Integrationsverantwortliche

1. prüft Branch, Übergabedatei und Testergebnisse,
2. führt auf `integration/<Datum>` zusammen und löst Konflikte fachlich,
3. vergibt die endgültige Schemanummer,
4. überträgt die Übergabedateien in die zentralen Dokumente und aktualisiert den Status in [FREEBUFF.md](../ki-agenten/FREEBUFF.md). Die Übergabedateien bleiben als Protokoll erhalten,
5. führt Build, alle Tests und die Oberflächentests aus und wartet das Ergebnis von GitHub Actions ab,
6. übernimmt den Stand per Pull Request nach `main` und informiert die übrigen Agenten, `main` zu übernehmen,
7. ergänzt den [Obsidian-Vault](PROJEKTGEDAECHTNIS.md#vault-aktualisieren) um den neuen Hauptstand oder prüft, dass der automatische Abgleich ihn übernommen hat, sofern der Vault lokal erreichbar ist.

Zusammengeführt wird mit einem Merge-Commit. So bleiben die Commits der Agenten erhalten.

## Gemeinsame Dateien

Diese Stellen berühren mehrere Aufgaben. Änderungen dort klein halten, nur ergänzen und unter „Gemeinsame Änderungen“ in der Übergabedatei nennen.

| Bereich | Dateien | Regel |
|---|---|---|
| Datenbank | `core/schema.ts`, `CREATE TABLE` in `core/` | Schemanummer im Branch um genau 1 gegenüber `main` erhöhen. Tabellen nur ergänzen, bestehende nicht umbauen. Umbauten vorher abstimmen. Die endgültige Nummer vergibt die Integration |
| IPC | `core/main.ts`, `core/preload.ts`, `shared/api.ts` | Neue Kanäle mit strengem Schema in eigenem Block. Schemas in eine eigene Datei unter `shared/` legen. Kanäle, die Arbeit starten, in `starting` eintragen |
| Sicherheit | `core/rights.ts`, `core/processes.ts`, `core/secrets.ts`, `core/git-program.ts`, `core/git.ts` (`inspect`, `repository`), `shared/text.ts`, `index.html` | Prüfungen nie entfernen oder lockern. Jede Änderung vorher abstimmen |
| Abhängigkeiten | `package.json`, `package-lock.json` | Keine neue Abhängigkeit ohne Abstimmung |
| Oberfläche | `ui/app.tsx`, `ui/style.css`, `ui/workspace.tsx` | Eigene Ansicht in eigener Datei, hier nur einbinden |

Abstimmen heißt: Vorschlag in die Übergabedatei schreiben, pushen und die Antwort des Integrationsverantwortlichen abwarten. Unabhängige Arbeit geht so lange weiter.

## Empfohlene Schutzregeln für `main`

Noch nicht eingerichtet. Die Entscheidung liegt bei den Verantwortlichen.

- Änderungen nur über Pull Requests, mit einer Zustimmung
- Force-Push und Löschen gesperrt
- Die drei Prüfungen aus `NEXUS packages` als Voraussetzung, sobald sie auf allen Plattformen bestehen. Bei reinen Dokumentationsänderungen laufen sie nicht. Vor dem Einschalten muss dafür eine Lösung stehen, sonst bleiben solche Pull Requests blockiert
- Tags `basis-*` gegen Änderung schützen
