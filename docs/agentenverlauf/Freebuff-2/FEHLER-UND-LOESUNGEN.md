---
typ: fehler-und-loesungen
agent: Freebuff-2
hauptchat: "[[NEXUS 1]]"
aufgabe: "[[J08]]"
erstellt: 2026-12-29
tags:
  - nexus
  - agentenverlauf
  - freebuff-2
  - fehler
---

# Fehler und Lösungen

## F1 · Merge-Konflikt in `CHANGELOG.md`

**Symptom:** Beim Übernehmen von `origin/main` ([[Git-Verlauf/a18dc69f91e5]]) in den ersten J08-Stand meldete Git `CONFLICT (content): Merge conflict in CHANGELOG.md`.

**Ursache:** Beide Seiten ergänzten oben in `CHANGELOG.md` neue Abschnitte (J08 auf der einen, K06a/K13a/K15a auf der anderen Seite).

**Lösung:** Beide Abschnitte wurden erhalten; J08 steht vor den übernommenen Abschnitten. Die übrigen gemeinsamen Dokumente wurden ebenfalls auf den neuen Stand gebracht. Ergebnis war der Merge [[Git-Verlauf/578c2d382d0c]] mit Baum `32b487af376a`. Für die Sicherung wurde derselbe Baum als Einzelcommit [[Git-Verlauf/ee4e4b1be2a4]] auf `a18dc69` festgehalten.

**Vorbeugung:** Bei einer späteren Integration mit `main` müssen die zentralen Dokumente erneut abgeglichen werden; der J08-Abschnitt ist klein und getrennt erkennbar.

## F2 · Freebuff-Cloud-Reset ersetzt `.git`

**Symptom:** Nach einem Reset war `.git` nur noch eine Gitdatei auf eine fremde Worktree-Verwaltung; die eigenen Commits und der Branch `freebuff/j08-konflikte` waren nicht mehr direkt sichtbar. Der Arbeitsbaum blieb vollständig.

**Ursache:** Die Freebuff-Cloud verwaltet je Chat eine eigene Arbeitskopie in einem gemeinsamen Bare-Repository und ersetzt ein eigenes `.git`-Verzeichnis bei Bedarf. Die vorherige Git-Metadatenkopie wurde unter `~/.freebuff-own-git-...` gesichert.

**Lösung:** Beim ersten Reset (ca. 17:51 UTC) wurde ein frischer Klon verwendet und der Branch auf [[Git-Verlauf/a18dc69f91e5]] neu aufgebaut; der Arbeitsbaum stimmte mit dem Snapshot-Baum `32b487af376a` überein. Beim zweiten Reset (21:42 UTC) blieb der Arbeitsbaum erhalten; die exakten Commit-Daten von [[Git-Verlauf/ee4e4b1be2a4]] wurden aus der Sicherungskopie `.freebuff-own-git-20261229T214308Z-1bed1a` gelesen. Der Arbeitsbaum wurde mit einem temporären Index erneut als Baum `32b487af376a99746dbfe799b9347876f5543187` bestätigt.

**Test/Prüfung:** `git diff` zwischen dem Commit-Baum und dem Arbeitsbaum war leer; die Baum-ID per temporärem Index stimmte überein. `git status` war auf dem wiederhergestellten Branch sauber.

## F3 · `git push` ohne Zugangsdaten blockiert

**Symptom:** `git push -u origin freebuff/j08-konflikte` brach ab mit `fatal: could not read Username for 'https://github.com': terminal prompts disabled`.

**Ursache:** In der Cloud-Umgebung gab es keine Git-Zugangsdaten, keine SSH-Schlüssel, keinen Credential-Helfer, kein `gh` und keine Token-Umgebungsvariablen. `git credential fill` und `GIT_TERMINAL_PROMPT=0` bestätigten das.

**Lösung:** Push über Git blieb unmöglich. Die Veröffentlichung erfolgte über die verfügbaren GitHub-Integrationstools, getrennt vom lokalen Commit. Ein vollständiger Upload des 16-Datei-Stands über die API war in dieser Sitzung nicht praktikabel; deshalb Patchbeilage und Dokumentation (siehe [[ENTSCHEIDUNGEN#E8 · Patchbeilage für die GitHub-Sicherung]]).

**Offen:** Ein direkter Git-Push des vollständigen Commits aus einer Arbeitskopie mit Zugangsdaten steht aus.

## F4 · GitHub-Integrationstools zunächst nicht verfügbar

**Symptom:** Beim Sicherungsauftrag 17:50 UTC meldeten die Integrationstools „not currently available“. Ein Subagent konnte sie nicht nutzen.

**Ursache:** Die Integration war in dieser Sitzung zeitweise nicht erreichbar; Subagenten haben keinen Zugriff auf Integrationstools.

**Lösung:** Später im Dokumentationsabschnitt (ab 21:44 UTC) waren die GitHub-Tools verfügbar. Die Dokumentation und die Patchbeilage konnten damit auf den Branch gebracht werden. Der frühere Fehlversuch ist in der Chronik festgehalten.

## F5 · Oberflächentest `tests/project-ui.mjs` nicht ausführbar

**Symptom:** Der erweiterte Electron-Test konnte in der Freebuff-Cloud nicht gestartet werden. Electron benötigte fehlende Systembibliotheken (`libglib-2.0.so.0`, `libgobject`, `libnss3`, `libgtk` u. a.); ein Display/Xvfb fehlte. Auch `ELECTRON_OZONE_PLATFORM_HINT=headless` führte nicht zum Erfolg.

**Ursache:** Die schlanke Linux-Sandbox enthält keine grafische Laufzeit für Electron.

**Lösung:** Der Testcode wurde um das J08-Szenario erweitert und mit `node --check` syntaktisch geprüft. Die Ausführung bleibt für Windows oder macOS offen. Die Kernlogik ist durch die drei Vitest-Tests in `tests/git.test.ts` abgedeckt.

**Offen:** Oberflächentest unter Windows oder macOS nachholen (siehe [[OFFENE-PUNKTE]]).

## F6 · Erste Websuche zu „NEXUS J08“ ohne Ergebnis

**Symptom:** Die frühe Websuche nach „NEXUS J08“ lieferte keinen Projektkontext.

**Ursache:** NEXUS ist ein lokales Projekt; die Aufgabe stand in `docs/ki-agenten/FREEBUFF.md`.

**Lösung:** Ab dann ausschließlich im Repository gearbeitet. Keine externen Dienste oder Modellaufrufe.

## F7 · Patch-Anwendung allein ändert den Index nicht

**Symptom:** Ein Probelauf mit `git apply` auf `a18dc69` zeigte zunächst den unveränderten Basisbaum bei `git write-tree`, weil `git apply` standardmäßig nur den Arbeitsbaum ändert.

**Ursache:** `git apply` ist kein `git am`; der Index wird erst mit `git add -A` aktualisiert.

**Lösung:** Die Prüfung mit `git apply` und anschließendem `git add -A` ergibt den erwarteten Baum `32b487af376a99746dbfe799b9347876f5543187`. Die Anleitung in [[Anhang/README]] nennt deshalb die Schritte mit `git add -A` bzw. `git am`.

## F8 · Arbeitsbaum-Dateien nach Cloud-Reset untracked

**Symptom:** Nach dem Reset zeigte die von der Cloud verwaltete Arbeitskopie alle Dateien als untracked, weil der Cloud-Commit `Import cloud project files` leer war.

**Ursache:** Die Cloud-Arbeitskopie ist nicht der Projekt-Branch; der Projektstand liegt im Arbeitsbaum.

**Lösung:** Keine Datei gelöscht oder überschrieben. Der Projekt-Branch wurde aus der Sicherungskopie wiederhergestellt; alle Dateien waren danach wieder sauber. Vor dem Wechsel wurden keine Dateien verändert. Der Arbeitsbaum blieb deckungsgleich mit Baum `32b487af376a`.

## F9 · Dritter Cloud-Reset vor Phase 1

**Symptom:** Zu Beginn des Auftrags „Phase 1 – J08 abschließend sichern“ war `.git` wieder eine Gitdatei auf die Cloud-Worktree-Verwaltung; alle Projektdateien erschienen untracked.

**Ursache:** Die Freebuff-Cloud setzt die Arbeitskopie bei einem Snapshot zurück; die Sicherung `.freebuff-own-git-20261229T221800Z-bc7074` enthielt den Branch mit den Dokumentationscommits `ea2cb82`.

**Lösung:** Gitdatei nach `/tmp` verschoben, Sicherung als `.git` kopiert, `git fetch origin` ausgeführt. Der Arbeitsbaum war sauber; die GitHub-Historie des Branches wurde anschließend gemergt.

## F10 · `npm ci` scheitert an `node-gyp`/`tar`

**Symptom:** `npm ci` brach beim Bau von `node-pty` ab: `gyp ERR! UNCAUGHT EXCEPTION` / `TypeError: extract needs input or file` in `tar`.

**Ursache:** `node-gyp` lud die Node-Header herunter, konnte sie mit der installierten `tar`-Version aber nicht entpacken. Die Umgebung hat Node 24.22.1.

**Lösung:** `npm ci --ignore-scripts` installierte alle JS-Pakete. Build und alle Vitest-Tests laufen damit; `node-pty` wird in den Tests nicht benötigt. Der native Electron-Test bleibt ohnehin ohne Systembibliotheken nicht lauffähig.

## F11 · Zeitüberschreitungen in `context` und `retention`

**Symptom:** Im Standardlauf (`npm test`, 5 s je Test) liefen `tests/context.test.ts` und `tests/retention.test.ts` in `TestTimeoutError`. Mit `--testTimeout=30000` bestanden beide.

**Ursache:** Die SQLite-Tests sind auf diesem Linux-Rechner deutlich langsamer als auf dem Referenzrechner (Windows); sie gehören nicht zu J08.

**Lösung:** Nachweis mit erhöhtem Limit geführt; keine Assertions geändert oder Tests übersprungen. Alle übrigen 381 Tests bestanden im Standardlauf.

## F12 · Merge-Konflikte mit J07 und der neuen Oberfläche

**Symptom:** Beim Mergen von `origin/main` in den J08-Branch meldeten 13 Dateien Konflikte, darunter `core/git.ts`, `core/main.ts`, `core/preload.ts`, `shared/project.ts`, `ui/workspace.tsx`, `tests/project-ui.mjs` und zentrale Dokumente.

**Ursache:** J07 verlagerte Netzwerk-Git-Code nach `core/git-remote.ts` und die Git-Oberfläche nach `ui/git-tab.tsx`; J08 änderte dieselben Stellen.

**Lösung:** Alte `pull`-Implementierung verworfen und `clearConflictPreviews` in den `forget`-Rückruf der Remote-Anbindung übernommen; J08- und Push-Typen/Kanäle vereinigt; `ConflictView` als eigene Datei eingebunden; Tests und Logzeile zusammengeführt; zentrale Dokumente auf `main` belassen. Build und Tests bestanden.
