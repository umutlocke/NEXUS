---
typ: entscheidungen
agent: Freebuff-2
hauptchat: "[[NEXUS 1]]"
aufgabe: "[[J08]]"
erstellt: 2026-12-29
tags:
  - nexus
  - agentenverlauf
  - freebuff-2
  - entscheidungen
---

# Entscheidungen

## E1 · Fassungen getrennt und schreibfrei lesen

**Anlass:** Ein Konflikt darf nicht durch eine automatische Seitenwahl oder durch stilles Überschreiben des Arbeitsstands gelöst werden.

**Wahl:** `gitConflict` liest Indexstufe 1 (Basis), 2 (lokal) und 3 (fremd) sowie den Arbeitsstand getrennt. Gelöschte, binäre und gekürzte Fassungen werden gekennzeichnet; die Auflösungsgrenze beträgt 256 KiB. Sensible Namen und Sonderdateien bleiben gesperrt.

**Begründung:** Der Nutzer sieht alle drei Quellen und den aktuellen Arbeitsstand, bevor er entscheidet. Größen- und Inhaltsgrenzen schützen vor unbeabsichtigter Verarbeitung.

**Alternativen:** Ein zusammengeführter Diff hätte die Herkunft verschleiert; automatische Merge-Strategien wurden bewusst nicht angeboten.

## E2 · Auflösung erst nach bestätigter Vorschau schreiben

**Anlass:** Zwischen Vorschau und Bestätigung kann sich der Konflikt oder die Datei ändern.

**Wahl:** `gitResolvePreview` bindet die Auflösung an Konfliktcode, Indexstufen und Arbeitsstandshash. `gitResolve` prüft diese Bindung erneut und akzeptiert nur `text`, `side` (`local` oder `remote`) oder `delete`. Es schreibt atomar bzw. löscht sicher, merkt per `git add -A -- <pfad>` ohne Hooks vor und bestätigt Stufe 0.

**Begründung:** Eine veraltete oder falsch gebundene Bestätigung darf keine Datei überschreiben. Die ausdrückliche Auswahl verhindert eine automatische Seitenwahl.

**Alternativen:** Ein direkter Schreibaufruf ohne Vorschau wurde verworfen. Das automatische Fortsetzen von Merge oder Rebase gehört nicht zu J08; der Nutzer setzt extern fort oder bricht ab.

## E3 · Lesen und Schreiben über getrennte IPC-Kanäle

**Anlass:** Nur das Vormerken ist eine Schreibaktion und braucht die zentrale Rechteprüfung.

**Wahl:** `git-conflict` ist schreibfrei. `git-resolve-preview` erzeugt eine Vorschau ohne Schreibfreigabe. `git-resolve` nutzt `Projects.requireWrite` und ist während eines Klons oder aktiven Agentenauftrags gesperrt. Eingaben werden im Hauptprozess strikt validiert; der Renderer erhält keine Node-Rechte.

**Begründung:** Die bestehende Rechteprüfung aus M01/M02 bleibt die einzige Schranke. Ein direkter IPC-Aufruf kann die Freigabe nicht umgehen.

## E4 · Oberfläche mit ausdrücklichen Aktionen

**Anlass:** Die Bedienung soll ohne versteckte Standardauswahl auskommen.

**Wahl:** Die Konfliktansicht zeigt **Basis**, **Lokale Fassung** und **Fremde Fassung** getrennt sowie einen Editor für manuellen Text. Buttons: **Auflösung prüfen**, **Lokale Fassung übernehmen**, **Fremde Fassung übernehmen**, **Datei löschen**. Vor dem Schreiben erscheint die Bestätigungskarte **Auflösung vormerken** / **Abbrechen**. Bei Konflikt- oder Projektwechsel wird der Zustand verworfen.

**Begründung:** Jede Auflösung ist eine bewusste Nutzerentscheidung. Ein Wechsel macht eine alte Vorschau ungültig.

## E5 · Sauberer J08-Commit auf `a18dc69f91e5`

**Anlass:** Der erste Stand entstand auf `99e2e105a64b` und wurde mit `origin/main` (`a18dc69f91e5`) gemergt. Für die Sicherung sollte der Branch ohne unnötigen Merge-Verlauf an den freigegebenen Stand anschließen.

**Wahl:** Frischer Branch `freebuff/j08-konflikte` auf [[Git-Verlauf/a18dc69f91e5]]; derselbe Baum `32b487af376a99746dbfe799b9347876f5543187` wurde als ein Commit [[Git-Verlauf/ee4e4b1be2a4]] mit festen Autor-/Committer-Daten (29.12.2026, 17:56:00 UTC) festgehalten.

**Begründung:** Der Inhalt ist identisch mit dem geprüften Merge-Stand [[Git-Verlauf/578c2d382d0c]], der Branch bleibt aber direkt anschlussfähig. Autor und Committer sind als Freebuff gekennzeichnet.

## E6 · Keine Synchronisierung mit `main` und keine Zusammenführung

**Anlass:** Ausdrückliche Nutzervorgabe beim Sicherungsauftrag; `main` bewegte sich danach durch die Integration vom 29.12.2026 weiter auf [[Git-Verlauf/1b2f06a08466]].

**Wahl:** Kein `merge`, kein `rebase`, kein Push auf `main`, kein Force-Push, keine Änderungen an [[J07]] oder fremden Branches. Der J08-Branch bleibt auf [[Git-Verlauf/a18dc69f91e5]].

**Begründung:** Fremde Arbeit bleibt erhalten. Die Zusammenführung mit J07 und anderen Änderungen braucht eine ausdrückliche Freigabe durch die Verantwortlichen. Erwartete Konfliktstellen sind insbesondere `core/git.ts`, `core/main.ts`, `core/preload.ts`, `shared/project.ts`, `ui/workspace.tsx`, `ui/workspace.css`, `tests/project-ui.mjs` und die zentralen Dokumente.

## E7 · Dokumentationsbereich und Chat-Export

**Anlass:** Fork-Dokumentationsauftrag vom 29.12.2026, 21:43:03 UTC.

**Wahl:** Eigener Bereich `docs/agentenverlauf/Freebuff-2/` mit Obsidian-kompatiblen Notizen und YAML-Metadaten. Die Querverweise auf Commits nutzen `[[Git-Verlauf/<12 Zeichen>]]`. Die chronologische Rekonstruktion liegt als [[NEXUS-2]] bei. Es wurde kein weiterer Synchronisierungsdienst installiert; die vorhandene Obsidian-Synchronisierung von Codex bleibt unverändert.

**Begründung:** Die Dokumentation bleibt beisammen, ist mit dem Hauptchat [[NEXUS 1]] verknüpft und enthält keine Zugangsdaten, Systemanweisungen oder verborgenen Gedankengänge.

## E8 · Patchbeilage für die GitHub-Sicherung

**Anlass:** In der Freebuff-Cloud standen kein Git-Zugangsdatum und keine Git-Anmeldehilfe bereit. Über die GitHub-Integration ließ sich der Branch anlegen und Dokumentation hochladen, aber nicht der vollständige 570-KB-Dateistand in einem vertretbaren Schritt.

**Wahl:** Der Branch `freebuff/j08-konflikte` wird auf GitHub von [[Git-Verlauf/a18dc69f91e5]] abgeleitet und trägt die Dokumentation sowie eine komprimierte Patchbeilage des Commits [[Git-Verlauf/ee4e4b1be2a4]]. Der Patch stellt auf `a18dc69` den Baum `32b487af376a` her. Der vollständige Commit bleibt in der lokalen Arbeitskopie.

**Begründung:** So sind Arbeitsstand, Tests und Dokumentation auf GitHub nachvollziehbar gesichert, ohne fremde Arbeit zu verändern oder `main` zu berühren. Die Grenze ist in [[OFFENE-PUNKTE]] festgehalten.

## E9 · Übertragung per Merge, keine Umschreibung veröffentlichter Commits

**Anlass:** Auftrag „Phase 1 – J08 abschließend sichern“ vom 29.12.2026. Der Branch enthielt bereits veröffentlichte Dokumentationscommits; `origin/main` stand inzwischen auf [[Git-Verlauf/1b2f06a08466]].

**Wahl:** Die GitHub-Historie des Branches (`88dc3bdb5966`) und `origin/main` wurden in den lokalen Branch gemergt; kein Rebase, kein Force-Push. Ergebnis ist der Merge-Commit [[Git-Verlauf/3685adebc3a3]] mit beiden Elternteilen.

**Begründung:** Veröffentlichte Commits bleiben erhalten, J07, M06 und die übrige main-Arbeit bleiben vollständig enthalten, und der Branch bleibt ein nachvollziehbarer Aufgabenbranch.

## E10 · Konfliktansicht als eigene Datei `ui/conflict.tsx`

**Anlass:** J07 hatte den Git-Reiter aus `ui/workspace.tsx` nach `ui/git-tab.tsx` ausgelagert. Die alte J08-Oberfläche kollidierte damit.

**Wahl:** Die Konfliktansicht liegt in der neuen Datei `ui/conflict.tsx`. `ui/git-tab.tsx` reicht den ausgewählten Konfliktpfad, einen Hinweis und einen Neuladezähler durch; `ui/workspace.tsx` bindet `ConflictView` im Editorbereich ein und bleibt die gemeinsame Einbindungsstelle.

**Begründung:** Die Regel „eigene Ansicht in eigener Datei, gemeinsame Datei nur einbinden“ bleibt gewahrt. Die manuelle Auflösung und die erneute Versionsprüfung im Hauptprozess bleiben unverändert.

## E11 · Zentrale Dokumente bleiben unangetastet

**Anlass:** Die aktuelle AGENTS.md verlangt, dass Agenten nur `docs/uebergaben/<KENNUNG>.md` und den eigenen Agentenverlauf schreiben; zentrale Dokumente aktualisiert der Integrationsverantwortliche.

**Wahl:** Alle Konflikte in CHANGELOG.md, SECURITY.md, BETA7.md, ARCHITECTURE.md, HANDOVER.md, UMSETZUNG.md, FREEBUFF.md und ROADMAP.md wurden zugunsten des `main`-Stands aufgelöst. Die J08-Texte stehen in [docs/uebergaben/J08.md](../../uebergaben/J08.md).

**Begründung:** Keine Kollision mit parallelen Agenten und keine ungefragte Änderung zentraler Dokumente.

## E12 · Zweite Patchbeilage gegen den aktuellen main-Stand

**Anlass:** Ein direkter Git-Push bleibt in der Freebuff-Cloud ohne Zugangsdaten blockiert; die tatsächlichen Quelldateien sollen auf dem Aufgabenbranch gesichert sein.

**Wahl:** Die Quelldateien werden zusätzlich als komprimierte, geteilte Patchbeilage `j08-main.patch.gz.b64.part*` gegen [[Git-Verlauf/1b2f06a08466]] hochgeladen. Der Patch stellt alle J08-Änderungen in `core/`, `shared/`, `tests/` und `ui/` her.

**Begründung:** Die Beilage ist unabhängig prüfbar und reproduzierbar. Ein vollständiger Git-Push aus einer Arbeitskopie mit Zugangsdaten bleibt als möglicher nächster Schritt dokumentiert.
