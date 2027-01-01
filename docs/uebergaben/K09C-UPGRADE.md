# K09C-UPGRADE · Absturzsicherheit, Rückwärtskompatibilität und Upgrade-Abnahme

Agent: Claude NEXUS 2
Branch: `claude/k09c-upgrade-sicherheit` · Ausgangspunkt: `main` 0e5f1da (Schema 8, K06 bis K09)
Vorschlag für den Status: teilweise. Phase A ist abgeschlossen. In Phase B fehlt die Zustimmung zur Schemanummer, Phase C folgt danach. Ergänzt [K09](K09.md) und das [Beta-Upgrade](BETA-UPGRADE.md)
Bereit zur Integration: Phase A ja, Stand 45c18f8, einzeln auf `main` anwendbar. Ab Phase B setzt der Branch `claude/beta-upgrade-abnahme` voraus

## Änderungen für den Nutzer

Text für das Changelog:

- Endet NEXUS unerwartet, während ein Ausfallprofil arbeitet, bleibt der offene Schritt beim Ausfallprofil. Bisher ging er beim Fortsetzen ohne Hinweis wieder an das ausgefallene Modell.
- Ist das Arbeitsprofil nach dem Ausfall nicht mehr erreichbar, lässt sich der Auftrag trotzdem mit dem Ausfallprofil fortsetzen. Fertige Schritte bleiben erhalten.
- Wer nach einem Ausfall von vorn beginnt, sieht in der Freigabe, welches Profil zuletzt ausgefallen ist.
- Eine unterbrochene Aufgabe lässt sich auch nach einem Upgrade fortsetzen. Fertige Teilergebnisse bleiben erhalten und werden nicht erneut angefragt.
- Kann NEXUS eine einzelne Aufgabe nicht lesen, nennt die Meldung die Aufgabe und die vermutliche Ursache. Die übrigen Aufgaben bleiben nutzbar.
- Die Zeit, in der NEXUS nach einem Absturz beendet war, zählt höchstens bis zum Zeitlimit der Aufgabe als Laufzeit.

## Phase A · Wiederaufnahme

### Befund auf `main` 0e5f1da

Zehn der zwölf neuen Tests schlugen ohne Korrektur fehl.

| Nr. | Symptom | Ursache |
|---|---|---|
| A1 | Nach einem Absturz im Ersatzlauf fragt „Fortsetzen“ das ausgefallene Modell an. Die Freigabe nennt den Ersatz nur noch als Möglichkeit | Der Start setzte `checkpoint` ohne `outage` neu (`core/tasks.ts`) |
| A2 | Nach einem Ausfall erscheint „Kein passender Checkpoint“, wenn das Arbeitsprofil nicht mehr erreichbar ist, zum Beispiel bei beendetem Ollama. Es bleibt nur der Start von vorn | Der Plan enthält die Erreichbarkeit (`offline`) und wurde zeichengenau verglichen (`core/runner.ts`) |
| A3 | War das Arbeitsprofil schon beim Start nicht erreichbar, ging die Zuordnung zum Ersatz bei jeder Unterbrechung verloren | `outage` wurde nur nach einem fehlgeschlagenen Aufruf gesetzt |
| A4 | Nach einem Absturz über Nacht galt das Zeitlimit als weit überschritten. Fortsetzen war nicht mehr möglich, auch nicht mit dem höchsten Limit von einer Stunde | Die gesamte Zeit bis zum nächsten Start zählte als Laufzeit |
| A5 | „Von vorn starten“ fragte das ausgefallene Profil ohne Hinweis erneut an | Die Freigabe wertete den Ausfall nur beim Fortsetzen aus |

### Verhalten nach der Korrektur

| Ende während des Ersatzlaufs | Offener Schritt danach | Aufrufe ohne neue Freigabe |
|---|---|---|
| Absturz, auch mehrfach | Ausfallprofil | keine |
| Fenster schließen | Ausfallprofil | keine |
| Pause auf der Karte | Ausfallprofil | keine |
| Notstopp mit Neustart | Ausfallprofil, erst nach Aufheben des Notstopps | keine |
| Absturz, Arbeitsprofil danach nicht erreichbar | Ausfallprofil | keine |
| Absturz, Arbeitsprofil war nur vorher nicht erreichbar | Ausfallprofil | keine |

- Der Ersatz gilt nur für den offenen Schritt. Der folgende Schritt geht wieder an sein geplantes Profil.
- Jeder begonnene Aufruf zählt zum Aufruflimit der Karte und steht in der Verbrauchserfassung, ein abgebrochener als „unterbrochen“. Token und Kosten gelten danach als unbekannt und nicht als null.
- Ein zweiter Aufruf desselben Schritts ist nach einem Absturz nötig, weil die Antwort fehlt. Er startet nie von selbst, und die Freigabe nennt den möglichen Verbrauch.
- Fehlt das Ausfallprofil beim Fortsetzen, startet kein Aufruf. Der Ausfall bleibt vermerkt.

## Phase B · Rückwärtskompatibilität

### Befund mit den echten alten Programmen

Profil mit einer Karte mit Ausfallprofil, gespeichert von `main` 0e5f1da:

| Programm | Verhalten |
|---|---|
| Beta 5, Beta 6, Beta 7 | startet nicht. Der feste Meldungstext verweist auf Speicherplatz und Schreibrechte |
| Schema 8 vor K09 | startet, aber die Aufgabenliste scheitert mit technischem Text. Lief der Auftrag beim Beenden noch, startet es nicht |
| 0.8.2 | startet, die Übersicht scheitert |

**Korrektur zum [Beta-Upgrade](BETA-UPGRADE.md), U4:** „Öffnet ohne Warnung, kein Verlust“ gilt nur für Profile, deren Rollen noch aus der alten Version stammen. Sobald eine Rolle in der neuen Version gespeichert wurde, scheitert die gesamte Übersicht von 0.8.2 bis Beta 7 am unbekannten Recht `delegation`. Beta 5 bis 7 können dabei weiter Aufgaben speichern. Verloren ging im Test nichts, benutzbar ist die alte Version aber nicht.

Ausgelieferte Programme lassen sich nicht nachträglich ändern. **Der sichere Rückweg ist die automatische Sicherung unter `backups/vor-schema-…`**, die NEXUS vor dem Upgrade anlegt. Die Matrix prüft ihn für jede Ausgangsversion.

### Lösung

| Teil | Stand |
|---|---|
| Schemanummer 9 für das Format von K09. Ältere Versionen ab M03 lehnen das Profil dann mit deutscher Meldung ab | Zustimmung von Claude NEXUS 1 steht aus |
| Lesbare Meldung für eine einzelne Karte (`core/tasks.ts`) | umgesetzt |
| `tests/stored-format.test.ts` hält Felder und feste Werte von Aufgaben, Rechten, Anbietern, Warteschlange und Verbrauchsgrenzen je Schemanummer fest. Eine Änderung ohne neue Nummer schlägt fehl | umgesetzt |
| Fortsetzen nach einem Upgrade (B1) | umgesetzt |

**B1:** Eine in einer älteren Version unterbrochene Aufgabe ließ sich nach dem Upgrade nicht fortsetzen („Kein passender Checkpoint“). Der gespeicherte Plan wurde zeichengenau verglichen, neue Rechte und die Begründungstexte aus K08 reichten für eine Abweichung. `core/checkpoint.ts` vergleicht jetzt Personen, Modelle, Hinweise, Rollen, Rechte, Schritte, Skills und Ersatz. Ein geändertes Recht, Modell oder ein anderer Ersatz verlangt weiterhin eine neue Planung.

## Verlauf

| Datum | Teilphase | Ergebnis | Commit |
|---|---|---|---|
| 01.01.2027 | A · Wiederaufnahme nach Absturz | Fünf Fehler reproduziert und behoben, 12 Tests und ein Test am laufenden Programm | 45c18f8 |
| 01.01.2027 | B · Erkennung und Fortsetzen nach dem Upgrade | Alte Programme vermessen, B1 gefunden und behoben, Schutztest ergänzt. Schemanummer noch unverändert | dieser Commit |

## Entscheidungen

| Anlass | Wahl | Begründung | Verworfen |
|---|---|---|---|
| A2, Vergleich des Plans | Nach einem Ausfall zählen nur Personen, Rollen, Schritte, Skills und Ersatz. Erreichbarkeit, fachliche Hochstufung und Denkstufe dürfen abweichen | Die gespeicherten Ergebnisse gehören weiterhin zu diesem Plan. Rechte und Freigabe prüft NEXUS immer mit dem aktuellen Plan | Vergleich ganz entfernen. Eine andere Besetzung muss weiterhin neu geplant werden |
| A3 | `outage` auch bei nicht erreichbarem Arbeitsprofil setzen | Derselbe Vermerk steuert Anzeige, Freigabe und Fortsetzen. Kein neues Feld | Zweites Feld im Checkpoint |
| A4 | Laufzeit nach einem Absturz höchstens bis zum Zeitlimit anrechnen | Der Zeitpunkt des Absturzes ist unbekannt, der Aufruf selbst war aber durch das Limit begrenzt | Gar nicht anrechnen, das würde das Limit umgehen |

| U6, Karten mit Ausfallprofil in alten Versionen | Alte Versionen sollen das Profil ablehnen | Ein Programm, das nur einen Teil versteht und trotzdem schreibt, ist gefährlicher als eines, das nicht startet | Ausfallprofil neben `routing` ablegen. Alte Versionen überlesen und erhalten es dann, das ist gemessen. Beta 7 würde aber mit defekter Übersicht weiterarbeiten |
| Test für das Weiterarbeiten | Programmcode der alten Pakete in einem eigenen Testprozess ausführen | Nur so stehen die Ersatzanbieter vor dem Start von NEXUS fest | Anbieter im laufenden Paket ersetzen, siehe unten |

## Fehlgeschlagene Wege

- **Ungewollte echte Aufrufe:** Ein erster Entwurf von `tests/upgrade-work.mjs` ersetzte die Anbieter erst nach dem Start. NEXUS bindet die Aufruffunktion für Direktaufträge aber beim Start. Dadurch gingen drei Startversuche an das echte Codex-Programm, mit dem erfundenen Modell „mini“ und reinem Testtext. Einer wurde nachweislich wegen des unbekannten Modells abgelehnt, bei zwei weiteren auf demselben Weg wurde der Fehlertext nicht erfasst. Dieser Entwurf wurde nie committet. Jetzt stehen die Ersatzanbieter vor dem Laden von NEXUS fest, Programmstarts und Netzwerk sind gesperrt, und der Benutzerordner ist leer. Der Test prüft diese Sperren zuerst und bricht sonst ab.

- Der erste Entwurf des Programmtests meldete die Modelle unter einem falschen Feldnamen. Dadurch galt das Arbeitsprofil von Anfang an als nicht erreichbar. Korrigiert im Testadapter.

## Fehler und Lösungen

Siehe Befund A1 bis A5 und B1. Die Tests stehen in `tests/fallback-restart.test.ts`, `tests/fallback-restart-ui.mjs`, `tests/stored-format.test.ts` und `tests/upgrade-work.mjs`.

## Gemeinsame Änderungen

- `core/tasks.ts`: die Wiederaufnahme im Konstruktor und die Meldung in der Lesefunktion.
- `core/runner.ts`: Vergleich des Checkpoints, Hinweis beim Start von vorn, Vermerk bei nicht erreichbarem Arbeitsprofil. Signaturen unverändert. `freebuff/j11d-skill-backup` ändert dieselbe Datei an anderen Stellen.
- Neu: `core/checkpoint.ts`.
- Schema, IPC, Abhängigkeiten und `core/backup.ts`: bisher unverändert.

## Sicherheit

Text für SECURITY.md, Abschnitt „K08 und K09“:

- Auch nach einem Absturz oder normalen Beenden während des Ersatzlaufs bleibt der Ersatz für den offenen Schritt vorgesehen und wird erneut abgefragt.

Keine neuen Kanäle oder Rechte.

## Tests

Windows, isolierte Profile, simulierte Anbieter, keine Modellaufrufe.

| Befehl | Ergebnis |
|---|---|
| `npm run build` | bestanden |
| `npm test` | 576 von 576 bestanden, davon 12 neu |
| `node tests/fallback-restart-ui.mjs` | sechs Abläufe bestanden. Ohne Korrektur schlägt bereits der erste fehl |
| `board-ui`, `review-routing-ui`, `queue-ui`, `emergency-ui` | bestanden |

Nicht geprüft: macOS, Stromausfall während eines Schreibvorgangs.

## Offen

- Phase B (Rückwärtskompatibilität) und Phase C (Upgrade-Abnahme).
- Nach einem Absturz ist das Zeitlimit der Karte meist ausgeschöpft und muss vor dem Fortsetzen erhöht werden. Liegt es bereits bei einer Stunde, bleibt nur der Start von vorn.
- Bei automatischer Modellwahl kann nach dem Ausfall ein anderes Profil an die Stelle des Arbeitsprofils treten. NEXUS verlangt dann weiterhin eine neue Planung und startet nichts von selbst.
- Ausfallprofile für Review, Abstimmung und Hochstufung gibt es wie in K09 festgelegt nicht.

## Übergaben

- **Claude NEXUS 1:** Phase A ist unabhängig vom Beta-Upgrade integrierbar. Vorschlag für `package.json`: `"test:fallback": "npm run build && node tests/fallback-restart-ui.mjs"`.
- **Freebuff 2 (J11d):** `core/backup.ts` und `shared/plan.ts` bleiben unberührt.
