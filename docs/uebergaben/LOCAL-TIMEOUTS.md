# LOCAL-TIMEOUTS · Zeitlimit- und Abbruchlogik für lokale KI-Modelle

Branch: `freebuff/local-model-timeouts` · Ausgangspunkt: `main` (`6ef8df2984c9831c04b130f779a2e6e998a07d55`)
Vorschlag für den Status: teilweise. Teilphase 1 (Analyse und zentrales Zeitlimitmodul) ist umgesetzt; die Anbindung in `core/local.ts` folgt.
Bereit zur Integration: nein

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

## Verlauf

| Datum | Teilphase | Ergebnis | Commit |
|---|---|---|---|
| 01.01.2027 | Teilphase 1 | Analyse, zentrales Modul `core/local-timeouts.ts`, 7 Unit-Tests für Konfiguration und Watchdog | `40e320c` (Code), Dokumentations-Commit auf demselben Branch |

## Entscheidungen

- **Zentrale Konfiguration in eigenem Modul:** Alle vier Phasen plus Modellkatalog liegen in `core/local-timeouts.ts`. Keine Änderung an `core/main.ts`, UI, Schema oder anderen Anbietern. Verworfen: neue IPC-Kanäle oder Oberflächeneinstellungen, weil der Auftrag Änderungen an UI/Schema/main.ts ausschließt.
- **Startphase bleibt 180 s:** Wegen des beobachteten Verhaltens von LM Studio und Ollama (Header erst nach Modellstart) würde ein kurzes Verbindungslimit Kaltstarts früher abbrechen als bisher. Verworfen: pauschale Verkürzung auf 10–30 s.
- **Inaktivität zählt nur nicht-leere Textausgabe:** Nur nicht-leerer Antworttext (`content`, nach Trim nicht leer) setzt den Zähler zurück. Keep-alive-Kommentare, leere Deltas, Rollen-/Nutzungsereignisse und reine Leerzeichen lösen kein Zurücksetzen aus. Verworfen: Zurücksetzen bei jedem empfangenen Byte oder Chunk, weil Keep-alives sonst unbegrenzten Betrieb ermöglichen.
- **Gesamtlaufzeit 30 min:** Kontinuierliche Ausgabe darf länger als 180 s laufen, bleibt aber absolut begrenzt und unter dem Standard-Auftragslimit von 60 min. Verworfen: unbegrenzt oder über dem Warteschlangenlimit.
- **Eigene Timer statt `AbortSignal.timeout`:** Timer werden in `dispose()` explizit freigegeben und lassen sich mit kontrollierter Zeit testen. Verworfen: nicht abbrechbare `AbortSignal.timeout`-Signale.

## Fehlgeschlagene Wege

- Keine.

## Fehler und Lösungen

- Keine.

## Gemeinsame Änderungen

Keine. Kein Schema, kein IPC-Kanal, keine Oberfläche, keine Abhängigkeit, keine Änderung an `core/main.ts` oder anderen Anbietern.

## Sicherheit

- Jede Phase bleibt absolut begrenzt; Umgebungsvariablen werden auf feste Höchstwerte begrenzt, ungültige Werte fallen auf den Standard zurück.
- Leere Daten und Keep-alive-Signale führen nicht zu einer Verlängerung; nur nicht-leerer Antworttext setzt den Inaktivitätszähler zurück.
- Äußere Abbrüche (manueller Stopp, Notstopp, Auftragslimit, Beenden) werden unverändert an das kombinierte Signal weitergegeben; ihre Semantik bleibt erhalten.
- Keine neuen Kanäle, Rechte oder Zugänge; weiterhin nur HTTP zu `127.0.0.1` für Ollama und LM Studio.

## Tests

- `npx vitest run tests/local-timeouts.test.ts`: 7 Tests bestanden (Konfiguration, Umgebungsvariablen, Grenzen, Watchdog-Phasen, Aufräumen, Abbruchgründe).
- `npm run build`: bestanden (Exit 0).
- `npx tsc -p tsconfig.json --noEmit`: bestanden (Exit 0).
- `TMPDIR=/dev/shm npx vitest run`: **61 Dateien, 535 Tests bestanden, 1 übersprungen, 0 fehlgeschlagen** (536 gesamt), 33,9 s auf Linux.
- Noch nicht Teil dieser Phase: Tests mit simulierten lokalen Modellservern und Anbindung in `core/local.ts`.

## Offen

- Anbindung von `core/local.ts` an das zentrale Modul (Teilphase 2).
- Server- und Timer-Tests für langsame Antworten, längere Pausen, kontinuierliche Ausgabe, Verbindungsabbrüche, Notstopp und parallele Aufträge.
- Nicht geprüft: echte Modelle, Windows, macOS, Electron-Oberfläche.

## Übergaben

- **Integrationsverantwortlicher:** Nach Abschluss Branch prüfen, Umgebungsvariablen in der Betriebsdokumentation ergänzen (README/SECURITY) und die verbleibenden 180-s-Limits der anderen Anbieter getrennt bewerten.
- **Claude NEXUS 3 (Benchmark):** Die Standardwerte und Grenzen stehen in `core/local-timeouts.ts`; ein unabhängiger Benchmark kann die Werte über die genannten Umgebungsvariablen setzen, ohne Code zu ändern.

## Agentenverlauf (Obsidian)

- `docs/agentenverlauf/Freebuff-2/Uebergaben/2027-01-01-LOCAL-TIMEOUTS.md`
