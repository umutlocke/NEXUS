---
typ: fehler-und-loesungen
agent: Freebuff-1
plattform: Freebuff
zeitraum_start: 2026-12-27
zeitraum_ende: 2026-12-29
erstellt: 2026-12-29
aktualisiert: 2026-12-29
quellen:
  - "Chatverlauf Freebuff-1"
  - "docs/ki-agenten/FREEBUFF-GEGENPRUEFUNG.md, docs/entwicklung/UMSETZUNG.md, docs/entwicklung/HANDOVER.md"
  - "docs/reviews/INTEGRATION-2026-12-29.md"
tags:
  - nexus
  - agentenverlauf
  - freebuff-1
  - fehler
---
# Fehler und Lösungen · Freebuff-1

Die Einträge nennen Symptom, Ursache, Lösung und den Nachweis. Die Gegenprüfung R1 bis R7 stammt aus dem unabhängigen Prüfbericht von Codex gegen Stand a87c844; die Regressionstests entstanden jeweils vor der Behebung.

## F-01 · Zu große GitHub-Aufrufe und Dateien

- **Symptom:** Der erste GitHub-Commit-Aufruf in J01 war zu groß und wurde abgeschnitten. In J06 und J07 lag die Upload-Grenze je Aufruf bei etwa 60 KB; der Runner selbst hatte keinen Git-Schreibzugang.
- **Ursache:** Die GitHub-API-Integration begrenzt Größe und Anzahl der Felder je Aufruf; große Dokumente und Dateien überschreiten sie.
- **Lösung:** Kleine Commits; in J01 bis J05 Dokumenten-Uploads über temporäre GitHub-Actions-Workflows und temporäre Branches (`j01-docs`, `j02-apply` usw.), danach wurden Helferdateien und Branches entfernt und alle Blobs per Hash verglichen. In J06 wurden die neuen Tests nach `tests/clone.test.ts` gelegt, HANDOVER und UMSETZUNG in Haupt- und Archivdateien geteilt und FREEBUFF-Tabellen kompakter formatiert. In J07 wurden Code, Tests und Doku auf drei Commits verteilt und die Netzlogik nach `core/git-remote.ts` sowie der Git-Reiter nach `ui/git-tab.tsx` ausgelagert.
- **Nachweis:** Abschlussberichte J01 bis J07; Blob-Vergleiche; [[Aufgaben/J01]], [[Aufgaben/J06]], [[Aufgaben/J07]].
- **Restgrenze:** Die Upload-Grenze besteht weiterhin; künftige große Dateien müssen aufgeteilt oder außerhalb der API erstellt werden.

## F-02 · Fehlerhafte Upload-Hilfe in der R1-Phase

- **Symptom:** Der temporäre Anwende-Workflow scheiterte; `git apply` brauchte `--unidiff-zero`, und der Workflow-Text war beim Upload doppelt kodiert.
- **Ursache:** Die Upload-Hilfe behandelte den Workflow-Inhalt doppelt und erzeugte einen Patch ohne Kontextzeilen.
- **Lösung:** Upload-Hilfe korrigiert, R1 neu gestartet; danach lief der Workflow durch.
- **Nachweis:** R1-Commit [675ff5eaf914](https://github.com/umutlocke/NEXUS/commit/675ff5eaf914c710e187983626be4953f736e5b2) · [[Git-Verlauf/675ff5eaf914]]; [[Aufgaben/R1]].

## F-03 · Prüfbericht R1 bis R7 nicht angehängt

- **Symptom:** Die erste Nachricht zum Prüfbericht enthielt keinen Berichtstext; der Chat konnte R1 bis R7 nicht lesen.
- **Ursache:** Die Anlage fehlte in der ersten Nachricht.
- **Lösung:** Der Assistent bat um die Datei; der Benutzer reichte sie mit der nächsten Nachricht nach. Danach wurde der Bericht vollständig gelesen und in der Reihenfolge R1, R2, dann R3 bis R7 bearbeitet.
- **Nachweis:** [[CHRONIK#Gegenprüfung R1 bis R7 (22:11–22:12 UTC)]], [[Aufgaben/R1]].

## F-04 · Electron-UI-Tests zuerst ohne Display nicht ausführbar

- **Symptom:** In J02, M01/M02 und J03 konnten `tests/project-ui.mjs` und `tests/profiles-ui.mjs` lokal nicht laufen („kein Display, kein Electron-Binary“); die Oberfläche wurde nicht visuell geprüft.
- **Ursache:** Die Arbeitsumgebung hatte keinen X-Server und kein Electron-Paket.
- **Lösung:** Electron und Xvfb wurden nur temporär außerhalb des Repositorys bereitgestellt. Auf Wunsch des Benutzers liefen beide Tests am 27.12. um 20:22 UTC bestanden; ein weiterer Lauf prüfte das Klonformular. Später liefen die UI-Tests zu J04 bis J07 ebenfalls unter Xvfb. Die Tests blieben außerhalb des Repos und wurden nicht eingecheckt.
- **Nachweis:** [[CHRONIK#Oberflächentests (20:22 und 20:32 UTC)]], [[Aufgaben/J02]], [[Aufgaben/J03]].

## F-05 · npm ci scheitert am nativen node-pty-Build

- **Symptom:** `npm ci` brach im nativen Build von `node-pty` ab (`node-gyp`/`tar`: „extract needs input or file“).
- **Ursache:** Umgebungsproblem des nativen Builds in der Linux-Sandbox, nicht Teil der J07-Änderung.
- **Lösung:** `npm ci --ignore-scripts` für Abhängigkeiten; Build und Tests liefen damit. Die Grenze wurde in J06/J07 dokumentiert.
- **Nachweis:** [[Aufgaben/J06]], [[Aufgaben/J07]].

## F-06 · R1 · Branchwechsel überschrieb ignorierte Dateien

- **Symptom:** Ein Branchwechsel konnte lokale, von Git ignorierte Dateien überschreiben.
- **Ursache:** `git switch` ohne Schutzoption überschreibt ignorierte Dateien, wenn der Zielbranch sie enthält.
- **Lösung:** `git switch` nutzt `--no-overwrite-ignore`; bei Kollision oder fehlender Git-Unterstützung bricht der Wechsel mit Hinweis ab. DATEI, HEAD, Index und Branch bleiben unverändert; es gibt keine Ablage. Regressionstest zuerst rot, dann grün.
- **Nachweis:** [675ff5eaf914](https://github.com/umutlocke/NEXUS/commit/675ff5eaf914c710e187983626be4953f736e5b2) · [[Git-Verlauf/675ff5eaf914]]; [[Aufgaben/R1]].

## F-07 · R2 · Commit war nicht an bestätigten Inhalt gebunden

- **Symptom:** Zwischen Vorschau und Ausführung konnte sich der Index ändern; der Commit hätte dann nicht den bestätigten Inhalt enthalten. Fremde vorgemerkte Dateien mussten unangetastet bleiben.
- **Ursache:** Die Vorschau band nur den veränderlichen Index; ein normales `git commit` nutzt den aktuellen Index.
- **Lösung:** Die Vorschau bindet Projekt, HEAD und exakte Indexeinträge mit Modus, Inhalt und beiden Umbenennungsseiten an einen isolierten Baum. Der Commit nutzt `commit-tree` und ein CAS-Update der Referenz, ohne den echten Index zurückzusetzen. Schreiboperationen je Repository laufen nacheinander. Fremde Teilvormerkungen werden erkannt und nicht überschrieben; bei Abweichung wird die Bestätigung verworfen.
- **Nachweis:** Regressionstests für Inhalt, Modus, zusätzliche Datei, Umbenennung beidseitig, Teilvormerkung, Branchwechsel, Projektbindung und parallelen Commit. Commit [66126a023737](https://github.com/umutlocke/NEXUS/commit/66126a02373707f3b5edc30ef42bdbec42862042) · [[Git-Verlauf/66126a023737]]; [[Aufgaben/R2]].
- **Windows-Nachbesserung:** Auf 99153cc war der Modustest unter Windows rot (224 von 225), weil `chmod` dort keine Wirkung hat. [53cc242927aa](https://github.com/umutlocke/NEXUS/commit/53cc242927aa6dca28594d9f7f563aaf4e1b4b5a) · [[Git-Verlauf/53cc242927aa]] setzt den Modus direkt im Index; danach bestanden 225 von 225 unter Windows. Der Fehler steckte in der Testvorbereitung, nicht in der App.

## F-08 · R3 · Frischer Klon bei abweichender Git-Konfiguration nicht sauber

- **Symptom:** Bei globalem `core.autocrlf=true` war ein frischer Klon nicht sofort sauber; Zeilenenden konnten als Änderungen erscheinen.
- **Ursache:** Der Checkout übernahm die globale Zeilenenden-Konfiguration.
- **Lösung:** `git clone` setzt nur für den Checkout `-c core.autocrlf=false -c core.eol=native`; Benutzereinstellungen bleiben unverändert. Tests mit simulierter globaler `autocrlf`-Konfiguration prüfen LF, CRLF, `.gitattributes`, sauberen Status, echte Änderungen, Diff und Vormerken.
- **Nachweis:** [7414517abbff](https://github.com/umutlocke/NEXUS/commit/7414517abbff222ee602916086fe000c8988fd61) · [[Git-Verlauf/7414517abbff]]; [[Aufgaben/R3]].

## F-09 · R4 · Sensible Namen unvollständig erkannt

- **Symptom:** `.env.production`, `.npmrc`, private Schlüssel in Unterordnern oder die alte Seite einer Umbenennung konnten ohne Warnung vorgemerkt werden.
- **Ursache:** Der Namensfilter kannte nur einen Teil der Muster und prüfte nicht alle Pfadabschnitte und Umbenennungsseiten.
- **Lösung:** `sensitiveName` erkennt `.env`, `.env.*`, `.envrc`, `.npmrc` und weitere Schlüssel- und Konfigurationsnamen; `sensitivePath` prüft alle Pfadabschnitte, `sensitiveStaged` zusätzlich beide Umbenennungsseiten. UI warnt bei Auswahl, Vormerken und Commit; Meldungen enthalten keine Dateiinhalte. Der Filter bleibt ausdrücklich kein vollständiger Geheimnisschutz.
- **Nachweis:** [2b1903f5a6cc](https://github.com/umutlocke/NEXUS/commit/2b1903f5a6ccb1330c21ec9fff818918329f121e) · [[Git-Verlauf/2b1903f5a6cc]]; [[Aufgaben/R4]].

## F-10 · R5 · Freigabegrenzen und Klonziel nicht ausreichend durchgesetzt

- **Symptom:** Git-Schreibaktionen waren nicht im Hauptprozess an die Sitzungsfreigabe gebunden; ein einmal gewähltes Klonziel konnte vor dem Start ausgetauscht werden.
- **Ursache:** Die Prüfung lag zu nah an der Oberfläche; das Klonziel war nur ein Pfadtext.
- **Lösung:** `Projects.requireWrite` sperrt `git-stage`, `git-commit`, `git-create-branch` und `git-switch-branch` im Hauptprozess; **Bearbeiten erlauben** umfasst Editor und Git-Schreiben und ist in Dialog, UI und Tooltip benannt. `pick-clone-target` bindet die native Auswahl über `bindCloneTarget` an Pfad und Verzeichnisidentität; `Clones.run` prüft Identität und Leerstand vor dem Start erneut. Freie oder ausgewechselte Ziele werden abgewiesen.
- **Nachweis:** [94492b11a5a4](https://github.com/umutlocke/NEXUS/commit/94492b11a5a4f6b432bbbd80586bbb6097cf3dc1) · [[Git-Verlauf/94492b11a5a4]]; [[Aufgaben/R5]].

## F-11 · R6 · Branch und Tag mit identischem Namen verwechselbar

- **Symptom:** Bei einem Tag und Branch gleichen Namens zeigte die Branchliste Mehrdeutigkeiten bei Name, Markierung oder Wechsel.
- **Ursache:** `%(refname:short)` kürzt mehrdeutige Referenzen nicht eindeutig.
- **Lösung:** Die Branchliste nutzt `%(refname)` und entfernt `refs/heads/` gezielt; Upstreams werden aus `%(upstream)` abgebildet. Test mit Branch und Tag `other` prüft Anzeige, aktive Markierung und Wechsel hin und zurück.
- **Nachweis:** [c3a3166cad71](https://github.com/umutlocke/NEXUS/commit/c3a3166cad7158713ead8d6e8b53f073cb96c33e) · [[Git-Verlauf/c3a3166cad71]]; [[Aufgaben/R6]].

## F-12 · R7 · Hängender Git-Prozess und liegen bleibende temporäre Ordner

- **Symptom:** Nach Überschreiten des Ausgabelimits lief der Git-Prozess weiter; der Regressionstest brauchte 4539 ms und die Markierung entstand. Temporäre Ordner (`nexus-index-*`, `nexus-git-*`) konnten liegen bleiben.
- **Ursache:** `execFile` beendete den Prozess nicht zuverlässig; das Aufräumen verschluckte Fehler und prüfte nicht, ob der Ordner im eigenen tmpdir-Bereich liegt.
- **Lösung:** `spawn` mit begrenzter Ausgabe (stdout nach Vorgabe, stderr 64 KiB), SIGTERM, nach 200 ms SIGKILL, Warten auf `exit` und `close`. Temporäre Ordner werden nur direkt unter dem kanonischen `tmpdir`, ohne Links, mit höchstens 8 Wiederholungen bei EPERM/EACCES/EBUSY/ENOTEMPTY entfernt; danach klare Fehlermeldung. Keine Assertion entfernt oder abgeschwächt.
- **Nachweis:** Regressionstest nach der Behebung grün; Linux fünfmal bestanden; Build und 225 Tests in 29 Dateien; `tests/project-ui.mjs` unter Xvfb. Commit [2d0f53c0132a](https://github.com/umutlocke/NEXUS/commit/2d0f53c0132ac17a9dedb608383a3ca22be45bf7) · [[Git-Verlauf/2d0f53c0132a]]; [[Aufgaben/R7]]. Später unter Windows 7 von 7 Läufen bestanden ([21de97c6ae91](https://github.com/umutlocke/NEXUS/commit/21de97c6ae91787c245f12899467fd830fb31455) · [[Git-Verlauf/21de97c6ae91]]); die macOS-Wiederholungsserie steht aus.

## F-13 · J07 · Schaltfläche „Push prüfen“ beim Auslagern verloren

- **Symptom:** Der erste Push-Lauf in `tests/project-ui.mjs` fand die Schaltfläche **Push prüfen** nicht.
- **Ursache:** Beim Auslagern des Git-Reiters nach `ui/git-tab.tsx` wurde die Schaltfläche nicht mit übernommen.
- **Lösung:** Schaltfläche ergänzt; Build und UI-Test bestanden.
- **Nachweis:** [HANDOVER.md](../../entwicklung/HANDOVER.md#j07--push); [[Aufgaben/J07]].

## F-14 · J07 · Schutzlücken und drei Fehler bei der Integration mit M06

- **Symptom:** Nach dem Zusammenführen von J07 mit `main` (M06) fehlten in den ausgelagerten Git-Netzfunktionen die neuen Prüfungen. Drei Tests in `tests/hostile-git.test.ts` schlugen fehl: `remote.origin.receivepack` aus der Projektkonfiguration wurde beim Push ausgeführt; mit `pushurl` ging der Push an eine andere Adresse als bestätigt; unsichtbare Zeichen in Commit-Nachrichten verfälschten die Vorschau.
- **Ursache:** J07 war vor M05/M06 begonnen worden; die neuen Schutzfunktionen lagen noch in `core/git.ts` und nicht in `GitRemote`.
- **Lösung:** Der Integrationsverantwortliche übernahm `inspect`, `gitProgram`, `processes.guard()` und `processes.spawn` mit `network` in die Netzfunktionen; `git-push` steht in `starting`. Vorschau, Bindung und Kontrolle nutzen das tatsächliche Push-Ziel; mehrere Ziele werden abgelehnt; Projekte mit fremdem Empfangsprogramm werden abgelehnt; unsichtbare Zeichen werden sichtbar ersetzt. Die `descends`-Fassung von `main` blieb erhalten.
- **Nachweis:** [0e355397470c](https://github.com/umutlocke/NEXUS/commit/0e355397470cdf1695f042819d1d692b3a234704) · [[Git-Verlauf/0e355397470c]]; [Integrationsbericht](../../reviews/INTEGRATION-2026-12-29.md#zusammenführung-von-j07); [[Aufgaben/J07]].

## F-15 · J07 · Branch-Anlage über die GitHub-API

- **Symptom:** `GITHUB_UPDATE_A_REFERENCE` auf den noch nicht vorhandenen Branch `freebuff/j07-push` ergab `422 Reference does not exist`. Beim ersten Docs-Tree fehlte der Blob für `docs/ki-agenten/FREEBUFF.md`.
- **Ursache:** Eine Referenz muss existieren, bevor sie aktualisiert werden kann; der letzte geänderte Blob war noch nicht hochgeladen.
- **Lösung:** Branch mit `GITHUB_CREATE_A_REFERENCE` auf 97caa6b angelegt; den fehlenden Blob einmalig hochgeladen, danach den Tree erstellt und den Branch per Fast-Forward gesetzt. Baum-Vergleich bestätigte `53bf85fa…`. Kein Force-Push.
- **Nachweis:** [[Aufgaben/J07]], [[Uebergaben/2026-12-29-J07-Integration]].

## F-16 · Verworfener Weg: descends in J07 auf allen Plattformen abrunden

- **Symptom/Anlass:** Unter Linux lieferte `ps` Sekunden, `began` lag in Millisekunden; ohne Abrundung wurden Nachkommen nicht erkannt. J07 rundete `began` deshalb auf volle Sekunden ab.
- **Warum verworfen:** Unter Windows ist die Startzeit genau; das Abrunden hätte den Schutz gegen wiederverwendete Prozess-IDs gelockert. Zudem kann `ps` unter Linux laut J06-Übergabe in 2 von 20 Fällen mehr als eine Sekunde zurückliegen; das Abrunden allein reicht dort nicht. Die Integration behielt die Fassung von `main` (9337191) bei.
- **Nachweis:** [HANDOVER.md](../../entwicklung/HANDOVER.md) (Abschnitt J06/J07); [Integrationsbericht](../../reviews/INTEGRATION-2026-12-29.md#zusammenführung-von-j07).

## F-17 · Keine offizielle Chat-Exportfunktion

- **Symptom:** Für die rückwirkende Dokumentation stand keine Funktion bereit, den gesamten Chat als Markdown-Datei zu exportieren.
- **Ursache:** Freebuff bietet in dieser Sitzung nur die Chat-Suche und den sichtbaren Kontext, keinen Gesamtexport.
- **Lösung:** `NEXUS-1.md` wurde als ausdrücklich gekennzeichnete, bereinigte Rekonstruktion erstellt und separat bereitgestellt; die Dokumentation unter `docs/agentenverlauf/Freebuff-1/` ist davon getrennt und enthält keine Chatprotokolle.
- **Nachweis:** [[Aufgaben/DOKU-01]], [[OFFENE-PUNKTE]].

## Verworfene Wege und Fehlversuche im Überblick

| Weg | Grund für die Verwerfung | Wo dokumentiert |
|---|---|---|
| Weiter mit `main` synchronisieren | Remote bewegte sich mehrfach; Benutzer stoppte am 29.12. um 18:19 UTC | [[ENTSCHEIDUNGEN#D-14 · J07 sichern statt weiter mit main zu synchronisieren]] |
| Force-Push | Ausdrücklich verboten; hätte fremde Arbeit überschrieben | [[Aufgaben/J07]] |
| ZIP-Fallback für J07 | GitHub-Veröffentlichung gelang; kein Bedarf | [[Aufgaben/J07]] |
| `git add`/`commit` direkt auf dem echten Index (R2) | Fremde Teilvormerkungen wären gefährdet; TOCTOU | [[Aufgaben/R2]] |
| Ablage (`stash`) beim Branchwechsel | Versteckte Ablage unerwünscht; Verlustrisiko | [[Aufgaben/J05]] |
| Höhere Zeitlimits für Git-Tests | Tests sollten unter 5 s bleiben; Ursache beheben | [HANDOVER.md](../../entwicklung/HANDOVER.md) |
| Externe Diff-Helfer | Programmausführung über Git-Konfiguration | [[Aufgaben/J02]] |
| Unbereinigte Chatprotokolle auf GitHub | Datenschutzregel des Benutzers | [[ENTSCHEIDUNGEN#D-15 · Kennzeichnung statt offiziellem Chat-Export]] |
