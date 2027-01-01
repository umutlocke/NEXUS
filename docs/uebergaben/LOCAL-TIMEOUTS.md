# LOCAL-TIMEOUTS · Zeitlimit- und Abbruchlogik für lokale KI-Modelle

Branch: `freebuff/local-model-timeouts` · Ausgangspunkt: `main` (`6ef8df2984c9831c04b130f779a2e6e998a07d55`)
Vorschlag für den Status: fertig. Zentrale Logik, Anbindung, Tests und Dokumentation sind auf dem Branch abgeschlossen; echte Modelle, Windows, macOS und Electron-Oberfläche wurden nicht geprüft.
Bereit zur Integration: ja, Stand des letzten Commits auf `freebuff/local-model-timeouts`

## Änderungen für den Nutzer

Lokale Modellaufrufe über Ollama und LM Studio erhalten getrennte, zentral konfigurierbare Zeitlimits für Verbindungsaufbau, erste inhaltliche Antwort, Inaktivität während der Antwort und die absolute Gesamtlaufzeit. Laufende Textausgabe hält einen langen Aufruf am Leben, ohne das absolute Limit aufzuheben. Leere Daten und Keep-alive-Signale setzen den Inaktivitätszähler nicht zurück. Manueller Abbruch, Notstopp und die übergeordneten Grenzen der Warteschlange bleiben erhalten.

## Ausgangslage und Analyse

Bisher galt in `core/local.ts` ein einziges `AbortSignal.timeout(180000)` für den gesamten lokalen Aufruf. Es umfasste Modellkatalog, Modellprüfung, Verbindungsaufbau, Warten auf den ersten Token und die gesamte Streaming-Ausgabe. Bei großen Modellen oder mehreren parallelen Agenten führte das zu Abbrüchen, obwohl weiterhin sinnvolle Textausgabe ankam.

| Ebene | Bisheriges Limit | Verhalten |
|---|---|---|
| `core/local.ts` `localChat` | 180 s gesamt | Ein Timer für Suche, Verbindung und gesamte Antwort; keine Unterscheidung von Phasen, kein Zurücksetzen bei Textausgabe |
| `core/local.ts` `discover` | 6 s ohne Signal | Modellkatalog und Ollama-Modellprüfung; `Providers.probe` setzt zusätzlich 6 s |
| `core/queue.ts` | 60–3600 s je Auftrag, Standard 3600 s | Übergeordnetes Auftragslimit (`reason = 'zeit'`), umfasst alle Modellaufrufe eines Auftrags und Wiederholungen; parallele Aufträge haben eigene Controller |
| `shared/chat.ts` Kettenlimit | 30–900 s | Übergeordnetes Limit für Chat-Übergabeketten |
| `shared/queue.ts` | unverändert | Einstellungen bleiben ohne Änderung an Schema oder Oberfläche |
| Andere Anbieter | unverändert 180 s | `core/openai.ts`, `core/anthropic.ts`, `core/providers.ts` (CLI), `core/compatible.ts` bleiben unangetastet |

**LM Studio und Ollama:** Beide nutzen denselben `localChat`-Pfad. LM Studio liefert SSE (`data:`-Zeilen, `[DONE]`), Ollama NDJSON (`/api/chat`, `done: true`). Beide können während eines Kaltstarts der Modelle längere Zeit keine Antwort-Header senden. LM Studio sendet in diesem Fall gar nichts, bis das Modell geladen ist; bei Ollama erscheinen Header und erster Token häufig zusammen. Deshalb darf die Startphase nicht unter die bisherigen 180 s fallen. Ein kürzeres Verbindungslimit würde große Modelle beim Laden abbrechen.

## Zentrale Zeitlimitlogik (Teilphase 1)

`core/local-timeouts.ts` enthält die einzige Konfiguration, die Standardwerte, die Phasenlogik (`LocalTimeoutWatchdog`) und unterscheidbare Fehler (`LocalTimeoutError`).

| Phase | Standard | Bedeutung | Begründung |
|---|---:|---|---|
| `discoveryMs` | 6 s | Modellkatalog, unverändertes Verhalten von `discover` ohne Signal | Lokale Dienste waren bisher in 6 s erreichbar; keine Erhöhung |
| `connectMs` | 180 s | Vom Aufruf bis zu den HTTP-Antwortheadern, einschließlich Modellkatalog und Modellstart | Erhält die bisherige 180-s-Startgrenze, weil LM Studio und Ollama beim Laden keine Header senden |
| `firstContentMs` | 180 s | Ab Antwortheadern bis zur ersten nicht-leeren Textausgabe | Unveränderte Obergrenze für die Wartezeit bis zur ersten Antwort |
| `idleMs` | 90 s | Während der Antwort ab der letzten nicht-leeren Textausgabe | Längere Denk- oder Ladepausen werden beendet; laufende Textausgabe setzt den Zähler zurück |
| `totalMs` | 1800 s (30 min) | Absolute Obergrenze ab Aufrufbeginn | Erlaubt lange, kontinuierliche Antworten; bleibt unter dem Standard-Auftragslimit der Warteschlange (3600 s) |

Die übergeordneten Limits bleiben unverändert: `Queue` bricht weiterhin mit `reason = 'zeit'` ab, Chat-Ketten mit ihrem eigenen Limit, Notstopp mit `reason = 'halt'`, manueller Abbruch mit dem äußeren Signal. Der Watchdog kombiniert das äußere Signal per `AbortSignal.any`, ersetzt es nie und räumt seine Timer sowie den Abbruch-Listener in `dispose()` auf.

### Konfiguration

Die Werte können zentral über Umgebungsvariablen gesetzt werden. Gültige ganze Zahlen innerhalb der Grenzen werden übernommen; ungültige, zu kleine oder zu große Werte fallen auf den Standardwert zurück, damit kein Zeitlimit unbegrenzt wird. `resolveLocalTimeouts()` akzeptiert zusätzlich explizite Overrides für Aufrufer und Tests; Werte über dem Höchstwert oder unter 1 ms werden abgewiesen.

| Umgebungsvariable | Standard | Grenzen |
|---|---:|---|
| `NEXUS_LOCAL_DISCOVERY_TIMEOUT_MS` | 6000 ms | 500–60000 ms |
| `NEXUS_LOCAL_CONNECT_TIMEOUT_MS` | 180000 ms | 1000–900000 ms |
| `NEXUS_LOCAL_FIRST_CONTENT_TIMEOUT_MS` | 180000 ms | 1000–900000 ms |
| `NEXUS_LOCAL_IDLE_TIMEOUT_MS` | 90000 ms | 1000–600000 ms |
| `NEXUS_LOCAL_TOTAL_TIMEOUT_MS` | 1800000 ms | 60000–3600000 ms |

### Fehlermeldungen

Jede Phase hat einen eigenen `LocalTimeoutError` mit `stage` und `limitMs`:

- `discovery`: „Der lokale Modellkatalog hat nicht innerhalb von … geantwortet.“
- `connect`: „Verbindungsaufbau zum lokalen Modell-Dienst: Zeitlimit von … überschritten.“
- `first-content`: „Keine erste inhaltliche Antwort vom lokalen Modell innerhalb von … .“
- `idle`: „Antwort des lokalen Modells blieb … ohne neue Textausgabe.“
- `total`: „Maximale Gesamtlaufzeit des lokalen Modellaufrufs von … erreicht.“

Äußere Abbrüche werden getrennt übersetzt: manueller Abbruch („Lokaler Modellaufruf abgebrochen.“), Notstopp („Durch Notstopp beendet.“), Beenden („Beim Beenden von NEXUS angehalten.“) und Auftragslimit („Zeitlimit des Auftrags erreicht.“). Der ursprüngliche Abbruchgrund bleibt am äußeren Signal erhalten, damit Warteschlange, Chat und Auftragsführung ihre bisherige Einordnung behalten.

## Anbindung in `core/local.ts` (Teilphase 2)

- **Ablauf:** `localChat` erzeugt den Watchdog mit dem äußeren Signal. Modellkatalog und Modellprüfung laufen unter der Startphase. Vor dem Chat-Aufruf wird das Startbudget für die HTTP-Verbindung frisch gesetzt; nach den Antwortheadern beginnt die Wartezeit auf die erste inhaltliche Antwort. Ab der ersten nicht-leeren Textausgabe läuft der Inaktivitätszähler und wird bei jedem weiteren nicht-leeren Textstück zurückgesetzt. Die Gesamtlaufzeit läuft ab Aufrufbeginn durchgehend weiter.
- **Bedeutsamer Fortschritt:** `watchdog.progress()` wird nur bei `content`-Text aufgerufen, der nach `trim()` nicht leer ist. Leere Deltas, Rollen-/Nutzungsereignisse, SSE-Kommentare (`: ping`), leere Ollama-Zeilen, reine Leerzeichen und interne `thinking`-Daten setzen den Zähler nicht zurück. Leerzeichen werden weiterhin an die Ausgabe angehängt, damit Wortabstände erhalten bleiben.
- **Fehler:** Verbindungsfehler vor den Headern („… ist nicht erreichbar. Verbindung zum lokalen Dienst fehlgeschlagen.“), Abbruch während der Antwort („… hat die Verbindung während der Antwort unterbrochen.“) und vorzeitiges Schließen („… hat die Verbindung vor dem Ende der Antwort geschlossen.“) sind von den Zeitlimitfehlern unterscheidbar. Ungültige JSON-Antworten werden als „Ungültige Antwort vom lokalen Dienst.“ gemeldet. HTTP-Fehler, Antwortgröße, Ausgabelänge, Denkstufen- und Modellprüfung bleiben unverändert.
- **Aufräumen:** `finally` ruft zuerst `watchdog.dispose()` (Timer und äußerer Abbruch-Listener), danach `reader.cancel()`, `reader.releaseLock()` und die bisherige Verbrauchsmeldung. `api` sendet `Connection: close`, damit lokale HTTP-Verbindungen nach Erfolg, Zeitlimit oder Abbruch nicht im Verbindungspool offen bleiben. `discover` räumt seinen eigenen 6-s-Timer ebenfalls in `finally` auf. Der Reader wird unmittelbar nach den Antwortheadern erzeugt, bevor der Abbruchstatus geprüft wird; so wird auch bei einem Abbruch direkt nach den Headern der Response-Stream freigegeben.
- **Äußere Signale:** Ein bereits abgebrochenes Signal beendet den Aufruf vor jedem `fetch`. Während des Laufs bleibt `AbortSignal.any([outer, watchdog])` aktiv; der ursprüngliche Grund (`halt`, `pause`, `zeit` oder manueller Abbruch) bleibt am äußeren Signal erhalten.
- **API-Verträglichkeit:** Die öffentlichen Signaturen bleiben erhalten; `discover` und `localChat` nehmen optional `timeouts` als letzten Parameter für Aufrufer und Tests an. `core/providers.ts`, `core/queue.ts`, `core/chat.ts`, `core/harness.ts`, `core/main.ts` und andere Anbieter sind unverändert.

## Verlauf

| Datum | Teilphase | Ergebnis | Commit |
|---|---|---|---|
| 01.01.2027 | Teilphase 1 | Analyse, zentrales Modul `core/local-timeouts.ts`, 7 Unit-Tests für Konfiguration und Watchdog | `40e320c` (Code), `1ce2f08` (Dokumentation) |
| 01.01.2027 | Teilphase 2 | Anbindung in `core/local.ts`, 10 Phasentests mit simuliertem Server und kontrollierter Zeit, 2 Tests mit echtem lokalen HTTP-Server | `1f96fce`, `23d70b2`, `fa03439` (Dokumentation) |
| 01.01.2027 | Teilphase 3 | Randfall Streamfreigabe direkt nach Headern, Prettier-Formatierung, vollständige Abschlussprüfung, Abschlussdokumentation | `07ece85` (Code), `ea522e7` (Tests), `c937094` (Randfalltest/Format), Dokumentations-Commit auf demselben Branch |

## Entscheidungen

- **Zentrale Konfiguration in eigenem Modul:** Alle vier Phasen plus Modellkatalog liegen in `core/local-timeouts.ts`. Keine Änderung an `core/main.ts`, UI, Schema oder anderen Anbietern. Verworfen: neue IPC-Kanäle oder Oberflächeneinstellungen, weil der Auftrag Änderungen an UI/Schema/main.ts ausschließt.
- **Startphase bleibt 180 s:** Wegen des beobachteten Verhaltens von LM Studio und Ollama (Header erst nach Modellstart) würde ein kurzes Verbindungslimit Kaltstarts früher abbrechen als bisher. Verworfen: pauschale Verkürzung auf 10–30 s.
- **Inaktivität zählt nur nicht-leere Textausgabe:** Nur nicht-leerer Antworttext (`content`, nach Trim nicht leer) setzt den Zähler zurück. Keep-alive-Kommentare, leere Deltas, Rollen-/Nutzungsereignisse und reine Leerzeichen lösen kein Zurücksetzen aus. Verworfen: Zurücksetzen bei jedem empfangenen Byte oder Chunk, weil Keep-alives sonst unbegrenzten Betrieb ermöglichen.
- **Gesamtlaufzeit 30 min:** Kontinuierliche Ausgabe darf länger als 180 s laufen, bleibt aber absolut begrenzt und unter dem Standard-Auftragslimit von 60 min. Verworfen: unbegrenzt oder über dem Warteschlangenlimit.
- **Eigene Timer statt `AbortSignal.timeout`:** Timer werden in `dispose()` explizit freigegeben und lassen sich mit kontrollierter Zeit testen. Verworfen: nicht abbrechbare `AbortSignal.timeout`-Signale.
- **`Connection: close` für lokale Aufrufe:** Die lokalen Dienste liegen auf Loopback; der Verzicht auf Pooling kostet wenig und macht die Freigabe von Verbindungen nach Abbruch, Zeitlimit und Erfolg nachweisbar. Verworfen: offene Keep-alive-Sockets im globalen Fetch-Pool.
- **Reader vor der Abbruchprüfung erzeugen:** Damit wird auch bei einem Abbruch unmittelbar nach den Antwortheadern die Response-Body-Quelle zuverlässig storniert und der Lock freigegeben. Verworfen: Reader erst nach `connected()`/`throwIfStopped()` zu holen.
- **Keine Änderung an der Warteschlange:** Das Auftragslimit bleibt die oberste Grenze und wird weiterhin über den Abbruchgrund `zeit` gemeldet. Ein lokales Gesamtlimit von 30 min lässt Raum für das Standard-Auftragslimit von 60 min und Wiederholungen.

## Fehlgeschlagene Wege

- **Testannahme bei Abbruch direkt nach den Headern:** Zuerst wurde erwartet, dass der simulierte Stream `cancel()` zählt. Der Simulationsserver beendet den Stream beim Abbruch jedoch selbst per Fehler; `cancel()` wird dann nicht aufgerufen. Der Test prüft jetzt die tatsächlich entscheidende Freigabe: kein Text veröffentlicht, Stream entsperrt, keine Timer übrig.

## Fehler und Lösungen

- **Vorzeitiges Schließen war bisher nicht von einem Transportabbruch unterscheidbar:** Ein sauberes Stream-Ende ohne `done`/`[DONE]` und ein Fehler beim Lesen erhalten jetzt eigene Meldungen; die vorhandene Prüfung auf vollständige Antwort bleibt zusätzlich erhalten.
- **Abbruch direkt nach Antwortheadern:** Der Reader wird nun vor der Abbruchprüfung erstellt; `finally` storniert und entsperrt ihn auch dann. Test: `gibt den Stream frei, wenn direkt nach den Antwortheadern abgebrochen wird`.
- **Prettier-Abweichungen:** Die fünf neuen/geänderten Code- und Testdateien wurden mit der Projektkonfiguration formatiert; `npx prettier --check` ist grün.
- **GitHub-Upload:** Der Terminal-Push ist ohne Zugangsdaten nicht möglich (`could not read Username`). Die Zwischenstände werden wie bei J15 über die GitHub-Integration als reguläre Commits auf `freebuff/local-model-timeouts` gesichert und anschließend per `git fetch` und Blob-Abgleich verifiziert.

## Gemeinsame Änderungen

Keine. Kein Schema, kein IPC-Kanal, keine Oberfläche, keine Abhängigkeit, keine Änderung an `core/main.ts` oder anderen Anbietern.

## Sicherheit

- Jede Phase bleibt absolut begrenzt; Umgebungsvariablen werden auf feste Höchstwerte begrenzt, ungültige Werte fallen auf den Standard zurück.
- Leere Daten und Keep-alive-Signale führen nicht zu einer Verlängerung; nur nicht-leerer Antworttext setzt den Inaktivitätszähler zurück.
- Äußere Abbrüche (manueller Stopp, Notstopp, Auftragslimit, Beenden) werden unverändert an das kombinierte Signal weitergegeben; ihre Semantik bleibt erhalten.
- Der Watchdog entfernt seinen Abbruch-Listener und alle Timer in `dispose()`; Reader werden storniert und freigegeben; lokale HTTP-Verbindungen werden mit `Connection: close` beendet. Antwortgrößen- (5 MiB / 2 Mio. Zeichen), Ausgabelängen- (48.000 Zeichen) und Streamgrenzen bleiben erhalten.
- Keine neuen Kanäle, Rechte oder Zugänge; weiterhin nur HTTP zu `127.0.0.1` für Ollama und LM Studio.

## Tests

- `npx vitest run tests/local-timeouts.test.ts`: 7 Tests bestanden (Konfiguration, Umgebungsvariablen, Grenzen, Watchdog-Phasen, Aufräumen, Abbruchgründe).
- `npx vitest run tests/local-phases.test.ts`: 11 Tests bestanden mit simuliertem Ollama-/LM-Studio-Server und `vi.useFakeTimers()`: Modellkatalog-Timeout, langsamer Verbindungsaufbau, langsame erste Antwort mit SSE-Keep-alives, längere Pause mit leeren/Denk-/Leerzeichen-Daten (Inaktivitätszeitlimit), kontinuierliche Ausgabe über 180 s, absolutes Gesamtlimit trotz fortlaufender Ausgabe, Verbindungsfehler/Abbruch/vorzeitiges Ende, Abbruch direkt nach den Antwortheadern, manueller Abbruch und Auftragslimit, globaler Notstopp über `Queue.halt()`, parallele Aufträge mit unabhängigen Timern; jeweils Prüfung auf freigegebene Streams und `vi.getTimerCount() === 0`.
- `npx vitest run tests/local-socket.test.ts`: 2 Tests bestanden mit echtem lokalen `node:http`-Server auf einem freien Port (kein Port 11434/1234, kein echtes Modell): Freigabe von Stream und Verbindung nach Erfolg, Inaktivitätszeitlimit trotz Keep-alive-Zeilen, manuellem Abbruch und Socket-Abbruch; parallele echte Aufrufe mit Erfolg und Inaktivitätszeitlimit; offene Verbindungen jeweils 0.
- `npx vitest run tests/local-timeouts.test.ts tests/local-phases.test.ts tests/local-socket.test.ts tests/local.test.ts`: 25 Tests bestanden, davon 5 bestehende in `tests/local.test.ts`.
- `npm run build`: bestanden (Exit 0); `npx tsc -p tsconfig.json --noEmit`: bestanden (Exit 0).
- `node --test tests/ram-checks.mjs`: 12 Tests bestanden (bestehender lokaler Stream-/Diensttest).
- `TMPDIR=/dev/shm npx vitest run`: **63 Dateien, 548 Tests bestanden, 1 übersprungen, 0 fehlgeschlagen** (549 gesamt), 62,0 s auf Linux. Neu gegenüber `main`: 20 Tests in 3 Dateien.
- `npx prettier --check` auf den fünf Code-/Testdateien: bestanden. `git diff --check`: sauber.
- Nicht geprüft: echte Ollama-/LM-Studio-Modelle, Windows, macOS, Electron-Oberfläche, langsame Datenträger und Kaltstart großer Modelle.

## Offen

- Nicht geprüft: echte Ollama-/LM-Studio-Modelle, Windows, macOS, Electron-Oberfläche, langsame Datenträger und Kaltstart großer Modelle.
- Die 180-s-Limits anderer Anbieter (`core/openai.ts`, `core/anthropic.ts`, `core/compatible.ts`, CLI in `core/providers.ts`) bleiben außerhalb dieses Auftrags unverändert.
- Das lokale Gesamtlimit von 30 min ist eine neue Obergrenze; bei Bedarf kann der Integrationsverantwortliche die Standardwerte oder die Betriebsdokumentation anpassen.

## Übergaben

- **Integrationsverantwortlicher:** Branch übernehmen, Pull Request öffnen, Umgebungsvariablen in der Betriebsdokumentation ergänzen (README/SECURITY) und die verbleibenden 180-s-Limits der anderen Anbieter getrennt bewerten.
- **Claude NEXUS 3 (Benchmark):** Die Standardwerte und Grenzen stehen in `core/local-timeouts.ts`; ein unabhängiger Benchmark kann die Werte über die genannten Umgebungsvariablen setzen, ohne Code zu ändern.
- **M07/M08:** Die Warteschlange und ihre Zeitgrenzen sind unverändert; der lokale Aufruf liefert bei einem eigenen Zeitlimit eine unterscheidbare Fehlermeldung, der Auftrag bleibt wie bisher `pausiert`/`Fehler` je nach aufrufender Schicht.

## Agentenverlauf (Obsidian)

- `docs/agentenverlauf/Freebuff-2/Uebergaben/2027-01-01-LOCAL-TIMEOUTS.md`
