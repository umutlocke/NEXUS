---
titel: "Fehler und Lösungen"
agent: Claude 2
chat: NEXUS 2
hauptchat: NEXUS 1
plattform: Claude Code
aktualisiert: 2026-12-30
tags: [nexus, agentenverlauf, claude-2]
---

# Fehler und Lösungen

## Fehler in Tests und Messungen

| Nr. | Symptom | Ursache | Lösung |
|---|---|---|---|
| F1 | Test bleibt beim nachgestellten Absturz hängen, vier Prozesse bleiben übrig | Playwright startet Electron unter Windows über eine Shell. `app.process()` ist nur diese Shell | Prozess-ID aus der App selbst lesen. Übrige Prozesse nur nach Prüfung der Herkunft einzeln beendet |
| F2 | Aufräumen meldet „Permission denied“ und verdeckt den eigentlichen Fehler | Der Testordner war durch die übrigen Prozesse gesperrt | Aufräumen warnt nur noch, der Test schreibt Fortschrittszeilen |
| F3 | Scheinbares Speicherleck, DOM-Knoten wachsen | Elementverweise der Testautomatisierung hielten Knoten fest | Ohne Verweise messen und 1,5 s warten. Kein Leck in NEXUS |
| F4 | Test erwartet eine unterbrochene Zustellung, es sind vier | Die Nachricht ging an vier Mitglieder. Die Erwartung war falsch | Erwartung korrigiert |
| F5 | Build scheitert an `Map.groupBy` | In der TypeScript-Konfiguration nicht bekannt | Eigene kleine Gruppierung |
| F6 | „Senden bis Anzeige“ springt zwischen etwa 50 und 985 ms | Ein verstecktes Fenster zeichnet nur etwa einmal je Sekunde | Fenster sichtbar außerhalb des Bildschirms, Bildrate wird vor der Messung geprüft |
| F7 | `project-ui` bricht nach 150 s ab | Eigenes Zeitlimit zu knapp. Der Test braucht mit und ohne D1b 2:47 Minuten | Höheres Limit für diesen Aufruf |

**Verworfene Vermutungen zu F1.** Zuerst standen `requestAnimationFrame` und das Schließen des Fensters im Verdacht. Beides funktionierte.

**Verworfene Ansätze zu F6.** Zuerst wurde das Warten über Zeitgeber durch einen Nachrichtenkanal ersetzt, danach durch Beobachtung von DOM-Änderungen. Beides ließ die Ausreißer bestehen. Erst Zeitpunkte aus Hauptprozess und Fenster bei einem sichtbaren Fenster zeigten durchgehend rund 50 ms.

## Fehler im eigenen Entwurf zu D1

| Symptom | Ursache | Lösung | Prüfung |
|---|---|---|---|
| Beim schnellen Hochscrollen wurden nur 261 von 600 Nachrichten gezeigt | Das Ende des geladenen Teils galt als Ende des Chats, die Ansicht sprang | „Am Ende“ gilt nur, wenn keine neueren Nachrichten fehlen | `tests/letters-ui.mjs` |
| Klick auf einen Thread nach eigenem Senden wäre ans Ende gesprungen | Das Senden war noch als offen vermerkt | Bereits verarbeitetes Senden wird gemerkt | `tests/letters-ui.mjs` |

## F8 · Push trotz fehlgeschlagener Tests

Im letzten Lauf vor dem Push von [[Git-Verlauf/4828aea7a40c]] scheiterten 7 von 358 Tests, alle in `tests/git.test.ts` und `tests/clone.test.ts`. Der Befehl prüfte das Ergebnis nicht und pushte trotzdem.

- **Ursache des Pushs:** Test und Push standen ohne Bedingung hintereinander.
- **Ursache der Testfehler:** Nicht belegt. Die Fehlermeldungen wurden nicht gesichert. Vermutet wird ein Zeitlimit unter Last. Git-Code war durch D1b nicht geändert.
- **Nachprüfung:** Zwei volle Läufe mit je 358 Tests und ein Einzellauf der beiden Dateien bestanden. NEXUS 3 hat diese Tests danach beschleunigt.
- **Folge für die weitere Arbeit:** Ein fehlgeschlagener Testlauf stoppt den Push. Danach wird die Ursache geprüft und genannt.

## F9 · Git-Tests überschreiten das Zeitlimit auf dem gemeinsamen Hauptstand

Gefunden beim Prüfen dieser Dokumentation auf [[Git-Verlauf/1b2f06a08466]]. Am Code war nichts geändert, hinzu kamen nur Markdown-Dateien. In drei vollen Läufen scheiterten 2, 4 und 2 von 381 Tests, immer am Limit von 5 Sekunden.

| Test | Fehlgeschlagen in |
|---|---|
| `clone.test.ts`: J07 weist Push bei neueren Remote-Commits ab | 3 von 3 Läufen |
| `hostile-git.test.ts`: zeigt vor dem Push das tatsächliche Ziel | 2 von 3 Läufen |
| `git.test.ts`: committet nur die bestätigte Indexliste | 2 von 3 Läufen |
| `clone.test.ts`: J06 übernimmt einen sauberen Fast-forward | 1 von 3 Läufen |

- **Messung:** Liefen nur `clone.test.ts` und `hostile-git.test.ts`, bestanden alle 41 Tests. Die ersten beiden brauchten dabei 4,5 und 5,3 Sekunden. Es bleibt also keine Reserve. Eine Momentaufnahme nach dem ersten Lauf zeigte 8 Prozent Prozessorlast und keine Tests anderer Agenten.
- **Nicht geklärt:** Warum dieselben Tests bei der Integration bestanden.
- **Nicht geändert:** Die Git-Tests gehören nicht zu M08. Ein pauschal höheres Zeitlimit hat der Nutzer ausgeschlossen. Siehe [Übergabe](Uebergaben/2026-12-29-M08.md).

## F10 bis F14 · Funde aus M08b bis M08d

| Nr. | Symptom | Ursache | Lösung | Prüfung |
|---|---|---|---|---|
| F10 | Nach jedem Terminal bleiben unter Windows Pipe, Thread und Handles offen | `node-pty` 1.1.0 gibt sie nicht frei | Freigabe beim Ende der Shell | `tests/terminal.test.ts`, Dauerlauf |
| F11 | „Wissen“ braucht mit 4.000 Notizen 3,2 s | Alle Einträge werden gezeichnet | Schritte von 200 | `tests/memory-ui.mjs` |
| F12 | Eigene Messskripte hängen mit „Auftrag nicht freigegeben“ | Die Rückfrage zum Nutzungslimit blieb unbeantwortet. Kein Fehler in NEXUS | Der Test beantwortet Dialoge selbst | `tests/stress/soak.mjs` |
| F13 | Beim Scrollen in langen Chats springt die Ansicht um einen Schritt zurück | Eigener Fehler aus D1b. Nachgeladene Nachrichten treffen vor dem Scrollereignis ein, die gemerkte Position ist veraltet | Position unmittelbar vor dem Einsetzen lesen | `tests/letters-ui.mjs`, ohne Korrektur 6 von 6 gescheitert |
| F14 | Dauerlauf bricht nach dem Neuladen im Teambereich ab | NEXUS verwirft die Teamanmeldung bei jeder Navigation. Das ist gewollt | Der Test meldet sich neu an | `tests/stress/soak.mjs` |

**Ungeklärt.** `manual-ui` brach am 29.12.2026 einmal mit „Target crashed“ ab. 16 Wiederholungen mit dem neuen und 14 mit dem alten Stand bestanden. Der virtuelle Speicher war durch parallele Läufe knapp.

**F9 unter Last.** Während der Dauerläufe scheiterten 11 von 385 Tests, alle Git-Tests am Limit von 5 Sekunden. Ohne Fremdlast bestanden in einem Lauf alle 386, in vier weiteren scheiterten 3 oder 4 Push-Tests. Drei Vergleichsläufe auf [[Git-Verlauf/1b2f06a08466]] ergaben 4, 4 und 3 Ausfälle in denselben Dateien.

**Beinahe übersehen.** F13 zeigte sich zuerst als einmaliger Ausfall in der Testreihe. Eine einfache Wiederholung wäre wahrscheinlich grün gewesen.

## F15 bis F17 · Funde aus M08e

| Nr. | Symptom | Ursache | Lösung | Prüfung |
|---|---|---|---|---|
| F15 | Die Messung endet, obwohl noch vier Aufträge laufen | `page.waitForFunction` wartet in Playwright 1.66.1 nicht auf Promises. Auch `soak.mjs`, `ui.mjs` und `letters-ui` warteten deshalb an einigen Stellen nicht | Eigene Wartefunktion | Gegenprobe mit einem Promise, das immer `false` liefert |
| F16 | Der erste Start mit dem neuen Stand ist langsamer | Sicherung vor dem Schemawechsel, einmalig und gewollt | Keine | Start mit altem und aktualisiertem Profil verglichen |
| F17 | Das Fenster wächst im Dauerlauf um rund 50 MiB je Stunde, der JavaScript-Heap nicht | Chromium behält angebrochene Speicherseiten. Die lebenden Objekte bleiben bei rund 4 MiB | Keine in NEXUS. Neuladen gibt den Speicher frei | Speicherabbild nach 100 und 300 Runden |

**Fehlschluss bei F15.** Die erste Gegenprobe schien Playwright zu entlasten. Sie brach aber mit einem Skriptfehler ab und nicht am Zeitlimit. Erst die Ausgabe des Fehlernamens zeigte das.

## Sicherheit

- Der neue Kanal `read-window` nimmt nur Raum, Thread und Bezugsnachricht mit strengem Schema an und liefert höchstens 121 Nachrichten. Er liest dieselben Daten wie der vorhandene Kanal für den ganzen Verlauf. Siehe [SECURITY.md](../../../SECURITY.md).
- Vor der Zusammenführung mit M06 wurde geprüft, ob dessen Schutz vor manipulierten Inhalten den Leseweg betrifft. Das ist nicht der Fall. `hostile-ui` bestand mit D1b.
- Nach 25 harten Abstürzen waren alle 1.372 bestätigten Datensätze vorhanden.
- Eine Sicherheitslücke wurde in dieser Arbeit nicht gefunden. Gesucht wurde danach nicht gezielt.
