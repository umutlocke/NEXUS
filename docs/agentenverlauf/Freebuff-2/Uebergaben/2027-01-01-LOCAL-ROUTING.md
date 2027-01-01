---
typ: uebergabe
titel: 'Agentenverlauf Freebuff NEXUS 2 · LOCAL-ROUTING Integrationsprüfung lokales Routing'
von: Freebuff NEXUS 2
an: Claude NEXUS 1
datum: 2027-01-01
status: fertig
kennung: LOCAL-ROUTING
branch: freebuff/local-routing-integration
basis_branch: freebuff/local-model-discovery
basis_commit: 0adbf6bd36581a18e1cd6ff88c93fe5cf0aa7a18
erstellt: 2027-01-01
aktualisiert: 2027-01-01
quellen:
  - 'Benutzerauftrag LOCAL-ROUTING vom 01.01.2027'
  - 'docs/uebergaben/LOCAL-ROUTING.md'
  - 'docs/uebergaben/K08.md'
  - 'docs/uebergaben/K09.md'
  - 'docs/uebergaben/LOCAL-MODELS.md'
  - 'docs/uebergaben/LOCAL-TIMEOUTS.md'
tags:
  - nexus
  - agentenverlauf
  - freebuff-nexus-2
  - local-routing
  - integrationspruefung
---

# Agentenverlauf Freebuff NEXUS 2 · LOCAL-ROUTING

**Status:** fertig. Eigenständiger Integrationsbranch `freebuff/local-routing-integration` in separatem Worktree, zusammengeführt aus `freebuff/local-model-discovery` (`0adbf6b`), `origin/main` (`74a51f6`) und `codex/k09-ersatz` (`7a71984`). Zentrale Übergabe: [docs/uebergaben/LOCAL-ROUTING.md](../../../uebergaben/LOCAL-ROUTING.md). Kein Merge nach `main`, kein Force-Push. Remote-Code- und Prüfstand-Commit: `1cf1683c3fd4dd1f3166a7f79c35eda27b4f670c`; Abschlussdokumentation auf der Branch-Spitze.

## Auftrag und Abgrenzung

- Zusammenspiel von K08 (automatische Modellwahl), K09 (Ausfallersatz/Pausen) und LOCAL-MODELS/LOCAL-TIMEOUTS prüfen.
- Separater Integrationsprüfstand mit simulierten LM-Studio- und Ollama-Diensten, mindestens 15 aussagekräftige Szenarien.
- Tatsächliche lokale Modellkennungen mit Schrägstrich, Varianten, Instanzen und Tags; mehrere lokale Leistungsstufen; einfache, mittlere und komplexe Aufgaben.
- K09 bei nicht erreichbaren Diensten, entladenen Modellen, Verbindungsabbrüchen und Zeitüberschreitungen; lokale Bindung darf nie durch externe Anbieter umgangen werden; gestartete Aufrufe mit unklarem Ausgang nicht automatisch wiederholen; Verbrauch und Trennung von Ausfallersatz und fachlicher Hochstufung prüfen.
- Keine echten Modellaufrufe, keine Downloads, keine Änderungen an LM-Studio-Einstellungen, keine pauschalen Zeitlimiterhöhungen, keine grundlegende Neuentwicklung von K08 oder K09.

## Teilphase 1 · Integration und Basis

- Worktree und Branch `freebuff/local-routing-integration` von `freebuff/local-model-discovery` (`0adbf6b`) gestartet; `origin/main` (`74a51f6`) und `codex/k09-ersatz` (`7a71984`) konfliktfrei gemergt.
- Abhängigkeiten über `npm ci --ignore-scripts` aus dem Lockfile installiert; keine neuen Pakete.
- Basisprüfung vor und nach dem Merge: `tsc --noEmit` und `npm run build` Exit 0; `TMPDIR=/dev/shm npm test` nach dem Merge 66 Dateien, 579 bestanden, 2 übersprungen (581).

## Teilphase 2 · Prüfstand und Testmatrix

- **`tests/local-routing-fixtures.ts`:** `SimulatedServices` mit Fetch-Stub nur für `127.0.0.1:11434` (Ollama) und `127.0.0.1:1234` (LM Studio); `/api/v1/models`, `/v1/chat/completions` (SSE), `/api/tags`, `/api/show`, `/api/chat` (NDJSON); steuerbare geladene/entladene Modelle, Nichterreichbarkeit, Chat-Handler, Teilstreams und Token-Zähler. `Testbed` mit In-Memory-`History`, echten `Providers`/`TaskRunner`/`plan`, Fake-Invoke für externe Profile und Freigabeaufzeichnung.
- **`tests/local-routing.test.ts` (8):** exakte Kennungserkennung und Fähigkeiten; einfache Aufgabe low LM Studio; mittlere Aufgabe medium Ollama mit Denkstufe; komplexe Aufgabe high; unterschiedliche Modelle je Unteraufgabe; lokaler Vorrang und fachliche Hinweise; ungeladenes Modell ohne externen Ausweg; Varianten/Instanzen/Tags und boolesche Denkstufe.
- **`tests/local-routing-fallback.test.ts` (10):** nicht erreichbarer Dienst; entladenes Modell vor Start mit lokaler Reserve; entladenes Modell zur Laufzeit mit Pause und Freigabe; Verbindungsabbruch mit Teil-Token ohne automatische Wiederholung trotz `retries = 3`; lokale Reserve nur für offenen Schritt; fehlgeschlagene Reserve ohne Rückkehr zum Erstmodell; lokale Bindung gegen externe Reserve/Alternative; Trennung von Hochstufung und Ausfallersatz; keine Reserve bei Fehler der Hochstufung; keine Reserve und keine automatische Wiederholung bei Review-Fehler.
- **`tests/local-routing-timeouts.test.ts` (5):** unveränderte Standard-Zeitlimits; Verbindungs-Timeout; Erstinhalt-Timeout; Inaktivitäts-Timeout trotz Keep-alive; Auftragszeitlimit mit Ausfallpause und verweigerter Fortsetzung.
- **Summe:** 23 Tests in drei Dateien (22 Szenarien plus Standardwertprüfung).

## Teilphase 3 · Befund und isolierte Korrektur

- **Gefundener Kompatibilitätsfehler:** K09 ordnete `LocalTimeoutError` der Phasen `first-content` und `idle` als `Verbindungs- oder Anbieterfehler` statt `Zeitüberschreitung` ein. Ursache war die Klassifikation über Meldungstexte: Nur die `connect`-Meldung enthält „Zeitlimit“; die Meldungen für `first-content`, `idle`, `discovery` und `total` enthalten keines der Muster `timeout`, `zeitlimit` oder `timed out`.
- **Korrektur in `core/runner.ts`:** Import von `LocalTimeoutError` aus `./local-timeouts`; Ergänzung der Ausfallklassifikation um `e instanceof LocalTimeoutError`. Alle fünf Phasen werden damit als `Zeitüberschreitung` eingeordnet. Keine Änderung an Zeitlimits, Auswahl, Reserve, Pause, Verbrauch, Schema, IPC oder UI.
- **Weitere geprüfte Zusagen:** exakte Kennungen in Request und Verbrauch; LM Studio ohne Denkstufe vs. Ollama-Zeichenketten und boolesche Denkstufen; lokale Reserve nur bei anderem Modell; Pause vor Reserve; keine automatischen Wiederholungen bei gesetzter Reserve; unbekannter Tokenverbrauch bleibt in `meter.tokens` unbekannt, bekannte Teilwerte bleiben erhalten; Quellen `Aufgabe`, `Abstimmung`, `Erhöhung`, `Review` getrennt.
- **Prüfungen:** fokussierte Matrix 23/23; `npx tsc -p tsconfig.json --noEmit` Exit 0; `npm run build` Exit 0; `TMPDIR=/dev/shm npm test` 69 Dateien, 602 bestanden, 2 übersprungen (604), Exit 0; Prettier und `git diff --check` grün.

## Teilphase 4 · Dokumentation und Remote-Abgleich

- `docs/uebergaben/LOCAL-ROUTING.md` und diese Obsidian-Notiz angelegt.
- Remote-Branch über die GitHub-Git-Data-Schnittstelle erstellt, da der Terminal-Push keine Zugangsdaten hat: 31 Blobs bestehender Remote-Branches wiederverwendet, 5 neue Blobs (`core/runner.ts`, vier Testdateien) mit exakt passenden lokalen Blob-Hashes angelegt, Baum `41b1f7bc4ab0d55544f79c3e79468487c0c5fc70` erstellt und gegen den lokalen Baum geprüft; Commit `1cf1683` als Branch-Spitze gesetzt. Abschlussdokumentation als weiterer Commit auf derselben Branch-Spitze abgelegt.
- Kein Merge nach `main`, kein Force-Push.

## Grenzen

- Keine echten Ollama-/LM-Studio-Dienste, keine echten Modellaufrufe und keine Downloads; externe CLI-/Claude-Profile nur als Fake-Invoke.
- `discovery`- und `total`-Timeout nutzen dieselbe geprüfte Fehlerklasse, werden aber nicht separat simuliert.
- Windows, macOS und Electron-Oberfläche nicht geprüft; keine UI-Änderung vorgenommen.

## Übergabe an Claude NEXUS 1

Branch `freebuff/local-routing-integration` mit Commit `1cf1683` und Abschlussdokumentation prüfen und übernehmen. Die zentrale Übergabe enthält die vollständige Testmatrix, den Befund mit Ursache und Lösung sowie die Abgrenzung. Kein Merge nach `main`, kein Force-Push.
