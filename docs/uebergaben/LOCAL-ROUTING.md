# LOCAL-ROUTING · Integrationsprüfung für lokales Routing

Branch: `freebuff/local-routing-integration` · Ausgangspunkt: `freebuff/local-model-discovery` (`0adbf6bd36581a18e1cd6ff88c93fe5cf0aa7a18`), zusammengeführt mit `origin/main` (`74a51f6d1aa3aa0365713f795b19a98fa7593e9d`) und `codex/k09-ersatz` (`7a7198456b27c5a548121ca55833a5de810b890e`)
Vorschlag für den Status: fertig. Integrationsstand, Prüfstand, Testmatrix und isolierte Korrektur eines reproduzierbaren Kompatibilitätsfehlers sind auf dem Branch abgeschlossen; echte Dienste, Windows, macOS und Elektron-Oberfläche wurden nicht geprüft.
Bereit zur Integration: ja, Code- und Prüfstand-Commit `1cf1683c3fd4dd1f3166a7f79c35eda27b4f670c`; Abschlussdokumentation auf der Branch-Spitze.

## Änderungen für den Nutzer

Die drei Stände für lokales Routing sind in einem eigenen Integrationsbranch zusammengeführt. Ein separater Prüfstand simuliert LM Studio und Ollama mit ihren tatsächlichen Modellkennungen, ohne echte Modellaufrufe oder Downloads. Die automatisierte Matrix prüft 23 Szenarien zu K08, K09, lokalen Zeitlimits, lokaler Bindung, Ausfallersatz und Verbrauch. K09 ordnet Zeitüberschreitungen aus LOCAL-TIMEOUTS jetzt in allen Phasen korrekt als `Zeitüberschreitung` ein; zuvor wurden `first-content`, `idle`, `discovery` und `total` fälschlich als Anbieterfehler behandelt, weil nur die Meldungstexte von `connect` das Wort „Zeitlimit“ enthielten.

## Ausgangslage und Prüfstand

- **Branch und Worktree:** Eigener Branch `freebuff/local-routing-integration` in einem separaten Worktree. `origin/main`, `freebuff/local-model-discovery` und `codex/k09-ersatz` wurden lokal konfliktfrei zusammengeführt. Kein Merge nach `main`, kein Force-Push.
- **Prüfstand statt echter Dienste:** `tests/local-routing-fixtures.ts` installiert einen Fetch-Stub, der ausschließlich die Loopback-Ursprünge von Ollama (`127.0.0.1:11434`) und LM Studio (`127.0.0.1:1234`) bedient und fremde Ursprünge ablehnt. Simuliert werden `/api/v1/models`, `/v1/chat/completions` (SSE), `/api/tags`, `/api/show` und `/api/chat` (NDJSON), inklusive geladener/entladener Modelle, nicht erreichbarer Dienste, benutzerdefinierter Antworten, Teilstreams mit Verbindungsabbruch, Token-Zählern und Denkstufen.
- **Echte lokale Pfade:** Verwendet werden die echten Klassen `History` (In-Memory-Profil), `Providers`, `discover`, `localChat`, `LocalTimeoutWatchdog`, `plan`, `TaskRunner`, `UsageLog` und `TaskRegistry`-Aufrufe. Externe Anbieter (`codex`, `claude`) werden nur über einen aufzeichnenden Fake-Invoke simuliert; es entstehen keine echten Prozesse oder Netzwerkaufrufe.
- **Zeitsteuerung:** `vi.useFakeTimers()` mit den dokumentierten Umgebungsvariablen (`NEXUS_LOCAL_CONNECT_TIMEOUT_MS`, `NEXUS_LOCAL_FIRST_CONTENT_TIMEOUT_MS`, `NEXUS_LOCAL_IDLE_TIMEOUT_MS`) innerhalb der zulässigen Mindestwerte; danach werden Umgebung, Timer, Fetch-Stub und Datenbanken aufgeräumt. Die Standardwerte der Zeitlimits bleiben unverändert.
- **Neue Dateien:** `tests/local-routing-fixtures.ts`, `tests/local-routing.test.ts`, `tests/local-routing-fallback.test.ts`, `tests/local-routing-timeouts.test.ts`.
- **Geänderte Produktionsdatei:** nur `core/runner.ts` (Import und eine Bedingung in der Ausfallklassifikation). Keine Änderung an Schema, IPC, Oberfläche, Berechtigungen, Abhängigkeiten, `shared/router.ts`, `shared/plan.ts`, `core/local.ts`, `core/local-timeouts.ts` oder `core/usage.ts`.

## Testmatrix

| Nr. | Szenario                                                  | Geprüfte Zusage                                                                                                                                                                                                     |
| --: | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|   1 | LM Studio und Ollama mit tatsächlichen Kennungen          | `qwen/qwen3-8b@q4_k_m`, `hf.co/team/repo:q4_k_m`, `qwen/qwen3-8b:latest` werden exakt erkannt; fehlende Varianten, Instanzen und Tags sind nicht verfügbar; `/api/show` wird mit exakten IDs aufgerufen             |
|   2 | Einfache Aufgabe                                          | Automatische Auswahl der lokalen Stufe `low` (LM Studio, ohne Denkstufe); exakte Kennung im Request-Body; `stream_options.include_usage`; Verbrauch provider-/modellgenau                                           |
|   3 | Mittlere Aufgabe                                          | Auswahl des mittleren Ollama-Modells (`medium`), Route-Stufe `medium`, höhere Stufe `high`; Request sendet `think: "medium"`                                                                                        |
|   4 | Komplexe Aufgabe                                          | Auswahl der höchsten lokalen Stufe (`high`), Route-Stufe `high` ohne weitere Stufe; Request sendet `think: "high"`; exakte Ollama-Namensraumkennung                                                                 |
|   5 | Mehrere Unteraufgaben                                     | Pro Schritt unterschiedliche lokale Modelle/Stufen (`low` Studio, `medium` Ollama, `high` Ollama); drei Aufrufe, drei Verbrauchszeilen, Summe 21 Token                                                              |
|   6 | Gleiche Eignung und fachliche Hinweise                    | Lokaler Dienst wird bei gleicher Eignung vor Claude/Codex gewählt; fachlich passender Hinweis (`Sortierung`) schlägt gleichwertige Profile                                                                          |
|   7 | Ungeladenes Modell bei lokaler Bindung                    | `qwen/qwen3-8b` wird nicht fuzzy auf `qwen/qwen3-8b@q4_k_m` abgebildet; Abbruch vor jedem Aufruf, kein externer Ausweg                                                                                              |
|   8 | Varianten, Instanzen, Tags, boolesche Denkstufe           | `@q4_k_m` und `@q4_k_m:2` bleiben getrennt; komplexe Aufgabe nutzt Ollama `qwen/qwen3-8b:latest` mit `think: true`; Verbrauch exakt je Modell                                                                       |
|   9 | Vorab nicht erreichbarer lokaler Dienst                   | Ollama-Status `Nicht erreichbar`; Plan markiert den Schritt als offline mit Codex-Reserve; Freigabe abgelehnt → kein Aufruf; Freigabe erteilt → genau ein externer Ersatzaufruf                                     |
|  10 | Entladenes LM-Studio-Modell vor dem Start                 | Aufgabe mit nicht geladenem Studio-Modell; andere geladene Studio-Modelle werden nicht gewählt; lokale Ollama-Reserve wird erst nach Freigabe genutzt; keine externen Aufrufe                                       |
|  11 | Entladenes Modell zur Laufzeit                            | Modell verschwindet nach Probe; lokaler Aufruf scheitert und wird als `Fehler` ohne Token erfasst; Pause mit `Verbindungs- oder Anbieterfehler`; Freigabe abgelehnt → kein Ersatz; Freigabe erteilt → Codex-Reserve |
|  12 | Verbindungsabbruch während der Antwort                    | Teilausgabe mit 5 gemeldeten Token, danach Socketfehler; keine automatische Wiederholung trotz `retries = 3`; Pause; nach Freigabe Codex-Reserve; Gesamtverbrauch 22 Token erhalten                                 |
|  13 | Lokale Reserve nur für offenen Schritt                    | Erster Schritt scheitert (503); nach Freigabe Studio-Reserve für Schritt 1, danach reguläres Ollama-Profil für Schritt 2; Verbrauchszeilen Fehler/7/7                                                               |
|  14 | Fehlgeschlagene Reserve                                   | Erster Fehler → Pause; weitere Freigaben nutzen erneut die Reserve, nie still das Erstmodell; abgelehnte Freigabe löst keinen Aufruf aus                                                                            |
|  15 | Lokale Bindung                                            | `localOnly: true` mit externer Reserve in der Liste wird abgelehnt; keine Chat-/Ersatzaufrufe; bei `vote: 'switch'` wird nur eine lokale Alternative gewählt; Prüfprofil bleibt lokal                               |
|  16 | Trennung Hochstufung und Ausfallersatz                    | Primäres Modell fordert `raise` an; Abstimmung durch Prüfprofil genehmigt; Hochstufung nutzt die separate Alternative, nicht die Reserve; Quellen `Aufgabe`, `Abstimmung`, `Erhöhung`, `Review`; 30 Token           |
|  17 | Fehler der Hochstufung                                    | Alternative fällt aus; keine Reserve, keine automatische Wiederholung; Zustand `Blockiert`, keine Ausfallpause; Teilverbrauch 14 Token und dritte Zeile `Fehler`                                                    |
|  18 | Fehler des Review-Aufrufs                                 | Arbeitsschritt erfolgreich, lokaler Review-Aufruf scheitert; keine Reserve für Review, keine automatische Wiederholung trotz `retries = 3`; Zustand `Blockiert`                                                     |
|  19 | Standard-Zeitlimits                                       | Dokumentierte Standardwerte bleiben unverändert: `discovery 6 s`, `connect 180 s`, `first-content 180 s`, `idle 90 s`, `total 1800 s`                                                                               |
|  20 | Verbindungs-Timeout                                       | Timeout beim Verbindungsaufbau → `Zeitüberschreitung`; keine automatische Wiederholung trotz `retries = 3`; nach Freigabe Codex-Reserve; Gesamt-Token unbekannt                                                     |
|  21 | Erstinhalt-Timeout (gefundener Fehler)                    | Keine erste inhaltliche Antwort → vor der Korrektur fälschlich `Verbindungs- oder Anbieterfehler`, jetzt `Zeitüberschreitung`; keine automatische Wiederholung; nach Freigabe Reserve                               |
|  22 | Inaktivitäts-Timeout trotz Keep-alive (gefundener Fehler) | Erste Textausgabe, danach Keep-alive-Kommentar; Timeout → vor der Korrektur fälschlich Anbieterfehler, jetzt `Zeitüberschreitung`; keine automatische Wiederholung                                                  |
|  23 | Auftragszeitlimit                                         | Warteschlange bricht mit `zeit` ab; lokaler Aufruf wird `abgebrochen` erfasst; Pause mit `Zeitüberschreitung`; Fortsetzung wird wegen erschöpftem Auftragslimit abgelehnt, keine Reserve                            |

## Befund und isolierte Korrektur

### Reproduzierbarer Kompatibilitätsfehler: K09 verkannte lokale Zeitüberschreitungen

- **Symptom:** In den Szenarien 21 und 22 setzte K09 `checkpoint.outage = 'Verbindungs- oder Anbieterfehler'` statt `'Zeitüberschreitung'`. Die lokalen Aufrufe waren zuvor korrekt von `LocalTimeoutWatchdog` mit `LocalTimeoutError` beendet worden.
- **Ursache:** `LOCAL-TIMEOUTS` verwendet eigene Meldungen je Phase. Nur `connect` enthält „Zeitlimit“ („Verbindungsaufbau … Zeitlimit … überschritten“). `first-content` („Keine erste inhaltliche Antwort …“), `idle` („Antwort des lokalen Modells blieb … ohne neue Textausgabe.“), `discovery` („Der lokale Modellkatalog hat nicht … geantwortet.“) und `total` („Maximale Gesamtlaufzeit … erreicht.“) enthalten keines der von K09 gesuchten Muster `timeout`, `zeitlimit` oder `timed out`. Der Abbruchgrund `zeit` der Warteschlange traf dagegen zu, weshalb Szenario 23 schon vorher `Zeitüberschreitung` ergab.
- **Lösung:** `core/runner.ts` importiert `LocalTimeoutError` aus `./local-timeouts` und ergänzt die Ausfallklassifikation um `e instanceof LocalTimeoutError`. Damit werden alle fünf Phasen unabhängig vom Meldungstext als `Zeitüberschreitung` eingeordnet. Die bestehende Meldungstext-Prüfung bleibt für andere Anbieter und CLI-Zeitlimits erhalten.
- **Testabdeckung:** Verbindungs-, Erstinhalt- und Inaktivitäts-Timeout mit simulierten Diensten und kontrollierter Zeit; Discovery- und Gesamtlimit verwenden dieselbe Fehlerklasse und sind dadurch mit abgedeckt, wurden aber nicht separat in der Matrix simuliert.
- **Abgrenzung:** Keine Erhöhung oder Änderung von Zeitlimits, keine Änderung an K08-Auswahl, K09-Reserve/Pause, Verbrauchserfassung, Schema, IPC oder Oberfläche.

### Weitere geprüfte Integrationspunkte ohne Produktionsänderung

- **K08 mit lokalen Kennungen:** `discover` liefert die tatsächlichen Kennungen; `capabilities` prüft exakt; `routeStep` wählt Stufe und Denkstufe anhand der gemeldeten Fähigkeiten (LM Studio ohne Stufen, Ollama mit Zeichenketten `low/medium/high` oder booleschen Werten `[true, false]`); `localChat` sendet die Kennung unverändert. Schrägstriche, Varianten, Instanz- und Tag-Suffixe bleiben unterscheidbar.
- **Automatische Auswahl:** Einfache, mittlere und komplexe Aufgaben wählen `low`, `medium` und `high`; pro Unteraufgabe kann ein anderes lokales Modell gewählt werden; lokale Profile werden bei gleicher Eignung vor externen bevorzugt; fachliche Hinweise wirken vor dem Kostenrang.
- **K09-Ausfallpfade:** Nicht erreichbare Dienste und entladene Modelle führen vor dem Start zur Offline-Markierung mit Reserve; ein zur Laufzeit scheiternder Aufruf wird als gestarteter Aufruf gewertet, pausiert mit Ausfallgrund und verbraucht erst nach erneuter Freigabe die Reserve. Die Reserve wird nur für den offenen Schritt verwendet; nach einem Reservefehler bleibt die Reserve aktiv und es gibt keine stille Rückkehr zum Erstmodell.
- **Lokale Bindung:** `routing.localOnly = true` schließt externe Profile bereits in der Poolbildung aus. Eine externe Reserve in der Freigabeliste wird mit „Ausfallprofil nicht verfügbar oder nicht zulässig“ abgelehnt; eine externe Alternative wird nicht gebildet; ein externer Prüfer wäre nicht verfügbar. Der Runner prüft die Freigabe erneut und führt keine externen Aufrufe aus.
- **Keine automatische Wiederholung unklarer Aufrufe:** Bei gesetzter Reserve verhindert `singleAttempt` lokale Wiederholungen in `UsageLog.track`; die Tests setzen `retries = 3` und prüfen genau einen lokalen Aufruf vor der Pause. Das gilt auch für einen lokalen Review-Aufruf ohne eigenes Ausfallprofil.
- **Verbrauch und Trennung der Zwecke:** `model_calls` erfasst Quelle (`Aufgabe`, `Abstimmung`, `Erhöhung`, `Review`), Anbieter, exaktes Modell, Zustand und Token; lokale Aufrufe melden kein USD. Teilweise gemeldete Token eines abgebrochenen Streams bleiben erhalten. Ein fehlgeschlagener Aufruf ohne Tokenmeldung setzt den Zustand `Fehler` (bzw. `abgebrochen` beim Auftragszeitlimit) und führt dazu, dass die Gesamtsumme `meter.tokens` unbekannt bleibt. Ausfallersatz, fachliche Hochstufung und Review sind getrennte Quellen und Rollen; die Reserve wird weder als Alternative noch für Review oder Abstimmung eingesetzt.
- **Zeitgrenzen:** Die Standardwerte aus `LOCAL_TIMEOUT_DEFAULTS` sind unverändert und werden im Test festgeschrieben. Die Warteschlange bleibt mit ihrem eigenen Auftragslimit oberste Grenze; nach dessen Erschöpfung verweigert K09 die Fortsetzung.

## Verlauf

| Datum      | Teilphase                             | Ergebnis                                                                                                                                                 | Commit                                        |
| ---------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| 01.01.2027 | Teilphase 1 · Integration             | Branch und Worktree erstellt; `origin/main` und `codex/k09-ersatz` konfliktfrei in `freebuff/local-model-discovery` gemergt; Basis-Build und -Tests grün | lokaler Merge, Stand `8d65152` vor Prüfstand  |
| 01.01.2027 | Teilphase 2 · Prüfstand und Korrektur | Simulierte Dienste, 23 Szenarien, isolierte `LocalTimeoutError`-Einordnung in K09; Format, Typprüfung, Build und Gesamttests grün                        | `1cf1683` (Remote-Code- und Prüfstand-Commit) |
| 01.01.2027 | Teilphase 3 · Dokumentation           | Zentrale Übergabe und Obsidian-Notiz; Abgleich mit Remote-Baum und Blob-Hashes                                                                           | Dokumentations-Commit auf der Branch-Spitze   |

## Entscheidungen

- **Eigener Branch statt Direktänderung:** Die Prüfung integriert drei Stände und bleibt auf `freebuff/local-routing-integration` isoliert; `main`, `freebuff/local-model-discovery` und `codex/k09-ersatz` bleiben unverändert.
- **Simulierte Dienste auf Loopback-Ebene:** Fetch-Stub und echte `Providers`/`localChat`-Pfade prüfen die tatsächlichen HTTP-Pfade, SSE-/NDJSON-Parser, Watchdog-Timer und Request-Bodies ohne echte Dienste. Verworfen: direktes Mocken von `localChat`, weil sonst Kennungs-, Body- und Timeout-Integration ungeprüft bliebe.
- **Fake-Invoke nur für externe Anbieter:** CLI- und Claude-Profile werden nicht gestartet; ihre Aufrufe, Token und USD-Meldungen werden deterministisch aufgezeichnet. Verworfen: echte CLI-Prozesse, weil keine echten Modellaufrufe zulässig sind.
- **Fehlerklasse statt Meldungstexte:** K09 erkennt lokale Zeitüberschreitungen über `e instanceof LocalTimeoutError`; damit sind alle fünf LOCAL-TIMEOUTS-Phasen ohne fragile Textmuster abgedeckt. Verworfen: pauschale Erweiterung des Regex um einzelne Phrasen oder Änderung der LOCAL-TIMEOUTS-Meldungen.
- **Unbekannter Verbrauch bleibt unbekannt:** Wenn ein gestarteter lokaler Aufruf ohne Tokenmeldung scheitert, bleibt `meter.tokens` unbekannt (`undefined`); bekannte Teilwerte abgebrochener Streams bleiben erhalten. Die Tests erwarten dieses konservative K09-Verhalten statt einer Nullsumme.

## Fehlgeschlagene Wege

- **Erste Testannahmen zu `meter.tokens`:** In mehreren Fehlerszenarien wurde `0` oder die Summe der bekannten Aufrufe erwartet. `charge()` setzt die Gesamtsumme bei unbekanntem Verbrauch jedoch auf `undefined`; die Erwartungen wurden an das beabsichtigte konservative Verhalten angepasst.
- **Fortsetzung nach erschöpftem Auftragszeitlimit:** Erwartet war ein Reserveeinsatz nach Freigabe; K09 lehnt die Fortsetzung jedoch zu Recht mit „Zeitlimit erreicht“ ab. Der Test prüft jetzt Pause, Verbrauch, Ablehnung der Fortsetzung und dass keine Reserve aufgerufen wird.
- **Abstimmung ohne Prüfprofil:** Ein Testentwurf mit `vote: 'switch'` hatte kein Prüfprofil und wurde von `plan` abgewiesen. Für die lokale Bindung wurde ein lokales Prüfprofil ergänzt; der Test bestätigt jetzt zusätzlich, dass auch die Prüfung lokal bleibt.
- **Lokale Gleichstände:** Bei zwei lokalen Profilen mit gleicher Stufe und gleicher Eignung entscheidet die stabile ID-Reihenfolge. Der Gleichstandstest vergleicht deshalb gezielt ein lokales Profil mit externen Profilen; für fachliche Hinweise wird ein zweites lokales Profil verwendet.

## Fehler und Lösungen

- **K09 klassifizierte `first-content`- und `idle`-Zeitüberschreitungen als Anbieterfehler:** Siehe oben; `core/runner.ts` erkennt `LocalTimeoutError` jetzt direkt. Die Tests 21 und 22 (und 20 für `connect`) schlagen bei einem Rückfall fehl.
- **Testform beim Auftragszeitlimit:** Ein direktes `tasks.save` mit dem vollständigen `Task`-Objekt wurde vom strikten Formschema abgelehnt; der Test erstellt die Aufgabe jetzt direkt mit `seconds: 1` über den Prüfstand.
- **GitHub-Upload:** Der Terminal-Push hat keine Zugangsdaten. Der Remote-Commit wurde über die GitHub-Git-Data-Schnittstelle erstellt: 31 vorhandene Blobs der Remote-Branches wurden wiederverwendet, 5 neue Blobs für `core/runner.ts` und die vier neuen Testdateien angelegt und gegen die lokalen Blob-Hashes geprüft; der resultierende Baum `41b1f7bc4ab0d55544f79c3e79468487c0c5fc70` stimmt mit dem lokalen Baum überein.

## Gemeinsame Änderungen

Keine. Kein Schema, kein IPC-Kanal, keine Änderung an Sicherheitsmodell, Berechtigungen, Oberfläche, `core/main.ts` oder Abhängigkeiten. Die Datei `package-lock.json` bleibt unverändert; es wurden keine Pakete hinzugefügt oder aktualisiert.

## Sicherheit

- Die lokale Bindung wird serverseitig in der Planung und erneut bei der Freigabe geprüft; externe Reserve oder Alternative werden bei `localOnly` nicht zugelassen, auch nicht durch manipulierte Aufgabenlisten.
- Der Prüfstand kontaktiert nur die Loopback-Ursprünge von Ollama und LM Studio; der Fetch-Stub lehnt fremde Ursprünge im Test ausdrücklich ab. Es gibt keine echten Modellaufrufe, Downloads oder Änderungen an LM-Studio-Einstellungen.
- Gestartete lokale Aufrufe mit unklarem Ausgang werden nicht automatisch wiederholt, wenn eine Reserve konfiguriert ist; die Pause verlangt eine erneute Freigabe und weist auf möglichen Verbrauch hin. Fehlgeschlagene Aufrufe werden mit Zustand und bekannten Token erfasst.
- Zeitlimits werden weder erhöht noch abgeschaltet; Tests überschreiben sie nur innerhalb der dokumentierten Mindestgrenzen und stellen danach Umgebung und Timer wieder her.

## Tests

- `TMPDIR=/dev/shm npx vitest run tests/local-routing.test.ts tests/local-routing-fallback.test.ts tests/local-routing-timeouts.test.ts`: 3 Dateien, 23 Tests bestanden (8 Routing, 10 Ausfall/Bindung/Verbrauch, 5 Zeitlimits inklusive Standardwertprüfung).
- `npx tsc -p tsconfig.json --noEmit`: Exit 0.
- `npm run build`: Exit 0 (Vite-Build mit den bestehenden Hinweisen zu Chunk-Größe und `use client`-Direktiven in `lucide-react`).
- `TMPDIR=/dev/shm npm test`: 69 Testdateien bestanden, 602 Tests bestanden, 2 übersprungen (604), Exit 0. Gegenüber dem Stand nach dem Merge kamen die drei neuen Testdateien mit 23 Tests hinzu.
- `npx prettier --check core/runner.ts tests/local-routing-fixtures.ts tests/local-routing.test.ts tests/local-routing-fallback.test.ts tests/local-routing-timeouts.test.ts`: nach Formatierung bestanden. `git diff --check`: keine Whitespacefehler.
- **Nicht ausgeführt:** echte Ollama-/LM-Studio-Dienste, echte Modellaufrufe, Downloads, Windows, macOS, Electron-Oberfläche und manuelle UI-Prüfung.

## Offen

- Ein Probelauf mit echten lokalen Diensten und realen Modellkennungen bleibt der Integration vorbehalten; die Simulation deckt Protokolle, Kennungen, Auswahl, Ausfallpfade, Zeitlimits und Verbrauchsbuchung ab, nicht das tatsächliche Lade- und Antwortverhalten der Dienste.
- `discovery`- und `total`-Timeout werden über dieselbe Fehlerklasse wie die getesteten Phasen abgedeckt, aber nicht separat in der Matrix simuliert.
- Die Oberfläche wurde nicht geändert und nicht im Browser geprüft; die Prüfung konzentriert sich auf K08/K09-Logik und lokale Dienstgrenzen.
- Externe Anbieter sind im Prüfstand durch Fake-Invoke abgebildet; echte CLI- oder Claude-Aufrufe waren nicht Teil des Auftrags.

## Übergaben

- **Claude NEXUS 1:** Branch `freebuff/local-routing-integration` prüfen und übernehmen; Code- und Prüfstand-Commit `1cf1683c3fd4dd1f3166a7f79c35eda27b4f670c`, Abschlussdokumentation auf der Branch-Spitze. Kein Merge nach `main`, kein Force-Push.
- **K08/K09:** [K08](K08.md), [K09](K09.md); lokale Kennungen und Zeitlimits: [LOCAL-MODELS](LOCAL-MODELS.md), [LOCAL-TIMEOUTS](LOCAL-TIMEOUTS.md). Die Schnittstelle zwischen K09 und LOCAL-TIMEOUTS ist jetzt über `LocalTimeoutError` abgesichert.
