# LOCAL-MODELS · Kompatible Modellkennungen für lokale KI-Modelle

Branch: `freebuff/local-model-discovery` · Ausgangspunkt: `freebuff/local-model-timeouts` (`0bd85b3c1089bba4517185d8383828b6b44d4c1c`, enthält LOCAL-TIMEOUTS und `main` `6ef8df2`)
Vorschlag für den Status: teilweise. Teilphase 1 (Analyse und Spezifikation) ist abgeschlossen; Umsetzung und Tests folgen in Teilphase 2 und 3.
Bereit zur Integration: nein

## Änderungen für den Nutzer

Lokale Modellkennungen mit Hersteller- und Modellbezeichnung (zum Beispiel `qwen/qwen3-8b`) werden künftig von der Erkennung über die Profilzuordnung bis zum Modellauftrag unterstützt, soweit der jeweilige lokale Dienst sie verwendet. Sicherheitsgrenzen für lokale Modelle bleiben erhalten. Andere Anbieter und die Routinglogik von K08 werden nicht geändert.

## Teilphase 1 · Analyse der offiziellen Kennungen

### LM Studio

Offizielle Quellen (abgerufen am 01.01.2027):

- [GET /api/v1/models](https://lmstudio.ai/docs/developer/rest/list): Liefert `models[]` mit `type` (`llm`, `embedding`, `decision`), `publisher`, `key` („Unique identifier for the model“), `display_name`, `loaded_instances[].id` („Unique identifier for the loaded model instance“), optional `variants`/`selected_variant` und `remote_host`/`remote_model`-Feldern, die NEXUS bereits ausschließt.
- Offizielle Beispiele: `"key": "google/gemma-4-26b-a4b"` mit `"loaded_instances": [{"id": "google/gemma-4-26b-a4b"}]`, `"key": "deepseek-r1"`, `"key": "text-embedding-nomic-embed-text-v1.5-embedding"`, Varianten wie `google/gemma-4-26b-a4b@q4_k_m`.
- [model.yaml](https://lmstudio.ai/docs/app/modelyaml): Der kanonische Modellname hat die Form `publisher/model`, Beispiel `qwen/qwen3-8b`. Konkrete Basis-Schlüssel haben ebenfalls einen Schrägstrich, zum Beispiel `lmstudio-community/qwen3-8b-gguf`.
- [lms get](https://lmstudio.ai/docs/cli/get) und [lms load](https://lmstudio.ai/docs/cli/local-models/load): Quantisierung wird mit `@` adressiert (`llama-3.1-8b@q4_k_m`); geladene Instanzen können eine eigene Kennung oder automatisch einen Zähler (`model:2`) erhalten. Laut SDK-Beschreibung wird bei wiederholter Kennung eine Zahl angehängt.
- Beobachtete `/v1/models`-Kennungen mit Schrägstrich: `deepseek/deepseek-r1-0528-qwen3-8b`, `qwen/qwen2.5-vl-7b` (LM Studio JS Issue #325).
- `/v1/chat/completions` verwendet laut offiziellen Beispielen dieselbe Kennung im JSON-Feld `model`, zum Beispiel `lmstudio-community/qwen2.5-7b-instruct` oder `qwen/qwen3-8b`. Die Dokumentation nennt keine vollständige Zeichensatz-Grammatik für `key`; die SDK-Typprüfung verbietet vor allem Steuerzeichen und `__proto__` und begrenzt auf 1–1024 Zeichen. NEXUS bleibt deshalb bei einer eigenen strengen ASCII-Teilmenge statt beliebiger Zeichen.

**NEXUS-Unterstützung für LM Studio:** optional ein Hersteller-/Modellpaar mit genau einem Schrägstrich (`publisher/model`), optional eine Variante mit `@` und optional eine Instanzkennung mit `:`. Beispiele: `qwen/qwen3-8b`, `google/gemma-4-26b-a4b`, `qwen/qwen3-8b@q4_k_m`, `qwen/qwen3-8b:2`, `deepseek-r1`. Keine führenden, doppelten oder abschließenden Schrägstriche, keine Punktsegmente wie `..`, keine Leerzeichen, Steuerzeichen oder Unicode-Zeichen. Maximale Länge bleibt 100 Zeichen. Zeichenvorrat: Buchstaben, Zahlen, `.` `_` `-`, optional `/`, `@`, `:` in der genannten Reihenfolge.

### Ollama

Offizielle Quellen (abgerufen am 01.01.2027):

- [Ollama API-Dokumentation](https://github.com/ollama/ollama/blob/main/docs/api.md): Modellnamen haben die Form `model:tag`; `model` kann einen Namensraum wie `example/model` haben. Beispiele: `orca-mini:3b-q8_0`, `llama3:70b`. Das Tag ist optional und wird sonst als `latest` behandelt. Die Push-Beschreibung nennt ausdrücklich `<namespace>/<model>:<tag>`.
- [Ollama `types/model/name.go`](https://github.com/ollama/ollama/blob/main/types/model/name.go): vollständige Form `{host}/{namespace}/{model}:{tag}@{digest}` mit optionalen Teilen. Host: Buchstaben, Zahlen, `_`, `-`, `.`, `:`; Namespace: Buchstaben, Zahlen, `_`, `-`; Modell und Tag: Buchstaben, Zahlen, `_`, `-`, `.`; Slash trennt die Teile. Registry-Host, Namespace `library` und Tag `latest` sind Standardwerte.
- [GET /api/tags](https://docs.ollama.com/api/tags): Liefert `models[]` mit `name` und `model`; laut offizieller Implementierung enthält der angezeigte Name bei abweichendem Host oder Namespace entsprechende Schrägstriche (`namespace/model:tag` beziehungsweise `host/namespace/model:tag`).
- `POST /api/show` liefert Metadaten wie `details`, `model_info`, `capabilities`, `thinking`, aber keine verlässliche kanonische Namensrückgabe. NEXUS sendet den erkannten Namen unverändert als JSON-Feld `model`.
- Ollama Cloud wird weiterhin ausgeschlossen: Jede Kennung mit `cloud` (unabhängig von Groß-/Kleinschreibung) sowie Modelle mit `remote_host`/`remote_model` werden nicht angeboten oder aufgerufen.

**NEXUS-Unterstützung für Ollama:** `model[:tag]`, `namespace/model[:tag]`, `host/namespace/model[:tag]` sowie optional ein Digest `@sha256:<64 Hexzeichen>`. Zeichenvorrat: Buchstaben, Zahlen, `.` `_` `-`, `:` und `/` nach den offiziellen Komponentenregeln; Host zusätzlich mit `:` für Ports. Beispiele: `qwen3:8b`, `qwen/qwen3-8b`, `qwen/qwen3-8b:latest`, `hf.co/CompendiumLabs/bge-m3:latest`. Maximale Länge bleibt 100 Zeichen; Kennungen mit mehr als zwei Schrägstrichen, leeren Segmenten, Punktsegmenten wie `..`, führendem oder abschließendem Schrägstrich, Leerzeichen, Steuerzeichen oder Unicode werden abgelehnt.

### Gemeinsame Sicherheitsgrenzen

- Maximale Länge 100 Zeichen (bisherige Grenze in `modelId`, UI-Eingabe und Profil).
- Nur druckbares ASCII nach den jeweiligen Komponentenregeln; keine Steuerzeichen, Leerzeichen, Zeilenumbrüche, Backslashes, Prozentkodierung oder Unicode-Täuschzeichen.
- Keine Pfade: kein führender/abschließender/doppelter Schrägstrich, keine `.`-/`..`-Segmente, kein `file://`, `http://` oder `/`-Präfix.
- Keine externen Modellumleitungen: feste Loopback-Adressen (`127.0.0.1:11434` für Ollama, `127.0.0.1:1234` für LM Studio), feste Pfade, `redirect: 'error'`, Modellkennung nur im JSON-Feld `model`, Ausschluss von `remote_host`, `remote_model` und `cloud`-Kennungen.
- Keine Downloads, kein Laden/Entladen, kein Starten von Diensten und keine Änderungen an LM-Studio-Einstellungen. NEXUS nutzt weiterhin nur `GET /api/tags`, `POST /api/show`, `POST /api/chat`, `GET /api/v1/models` und `POST /v1/chat/completions`.
- Bestehende Grenzen bleiben: höchstens 100 gelistete Modelle, 5 MiB JSON-Antwort, 48.000 Zeichen Ausgabe, 2 Mio. Zeichen Puffer, 200.000 Zeichen Strom, unveränderte Zeitlimits aus LOCAL-TIMEOUTS.

## Teilphase 1 · Prüfung der Verarbeitungskette

| Schritt | Datei | Befund |
|---|---|---|
| Erkennung Ollama | `core/local.ts` `discover` / `inspect` | `valid(m.name)` lehnt `/` ab; `/api/show` und `/api/chat` senden den Namen bereits korrekt im JSON-Feld. Cloud-/Remote-/GGUF-/Completion-Prüfungen vorhanden. |
| Erkennung LM Studio | `core/local.ts` `discover` | `valid(instance.id)` lehnt `/` ab; `m.type === 'llm'`, `loaded_instances`, Remote-Flags vorhanden; keine Deduplizierung bei mehrfach gelisteten Instanzen. Verwendet weiterhin nur geladene Instanzen, nicht `m.key` als Ersatz für ungeladene Modelle. |
| Dienstanzeige / Fähigkeiten | `core/providers.ts` `probe`, `shared/capabilities.ts` | Reicht `discover`-Ergebnisse unverändert durch; `capabilities` vergleicht den Modellnamen exakt (`m.name === model`). Keine Änderung nötig; Schrägstrich funktioniert nach korrigierter Erkennung. |
| Onboarding | `shared/onboarding.ts` `problems` | Prüft mit `modelId` ohne Schrägstrich und nennt eine veraltete Zeichenliste. Muss providerabhängig prüfen und Schrägstrich für lokale Kennungen erlauben. |
| Profilschema / Import-Export | `shared/api.ts` `profileData`, `shared/profiles.ts` | `profileData.model` nutzt `modelId` ohne Schrägstrich; Import/Export und `teamAction` erben das. Muss zwischen lokalen Anbietern und CLI/API-Anbietern unterscheiden. `profileData.shape` und `.extend()` bleiben durch Zod-4-Refinement erhalten. |
| Profil speichern | `core/roster.ts` `save` | Einzelnes Profil speichert `modelId.parse(action.model ?? '')`; Import prüft `profileImport`. Muss dieselbe providerabhängige Regel nutzen. `capture`/`authorize` prüfen weiterhin nichtleere Modellkennung für lokale Profile. |
| Profil-UI | `ui/team.tsx` | Speichern-Button prüft `modelId.safeParse(agent.model)`; mit Schrägstrich wäre das Formular gesperrt. Muss die gemeinsame providerabhängige Prüfung nutzen; keine Umgestaltung der Oberfläche. |
| Modellauftrag | `core/harness.ts`, `core/chat.ts`, `core/runner.ts`, `core/usage.ts`, `core/providers.ts` | Reichen `agent.model` unverändert weiter; `UsageLog` speichert den Modelltext unverändert in SQLite. Keine Schemaänderung nötig. |
| Lokaler Aufruf | `core/local.ts` `localChat` | Prüft `discover(...).find(m => m.name === name)` und sendet `name` im JSON-Body. Muss die Kennung vor jedem Netzaufruf validieren, exakt abgleichen und ungültige Kennungen vor `fetch` abweisen. |
| Routing K08 | `shared/router.ts`, `shared/plan.ts` | Keine Änderung. `eligible` und `routeStep` nutzen `capabilities` mit exaktem Modellnamen; nach korrigierter Erkennung bleiben sie unverändert wirksam. |
| Zeitlimits | `core/local.ts`, `core/local-timeouts.ts` | Gemeinsamer Watchdog steuert auch Aufrufe mit Schrägstrich. Wechselwirkungen werden in Teilphase 3 getestet (langsame Erkennung, Inaktivität, parallele Modelle, Aufräumen). |

## Verlauf

| Datum | Teilphase | Ergebnis | Commit |
|---|---|---|---|
| 01.01.2027 | Teilphase 1 | Offizielle Kennungsformate recherchiert, NEXUS-Teilmenge festgelegt, gesamte Verarbeitungskette geprüft | Dokumentations-Commit folgt auf `freebuff/local-model-discovery` |

## Entscheidungen (vorläufig)

- **Eigene Hilfsdatei `shared/local-models.ts`:** Eine gemeinsame, reine Validierung für Kern und Oberfläche, damit Erkennung, Profilschema und UI dieselbe Regel verwenden. `modelId` bleibt für CLI- und API-Anbieter unverändert.
- **Keine Aufweichung für andere Anbieter:** Schrägstrich, `@` und Instanz-Suffixe werden nur bei `ollama` und `studio` erlaubt. Codex, Claude Code, OpenAI, Anthropic und kompatible APIs behalten ihre bisherige Prüfung.
- **LM Studio höchstens ein Schrägstrich:** Offiziell dokumentiert ist `publisher/model`; mehrfache Schrägstriche sind für `key` nicht belegt und werden als Pfadrisiko abgelehnt. `key` bleibt opak; NEXUS verwendet weiterhin die geladenen Instanzkennungen aus `loaded_instances[].id`.
- **Ollama nach offizieller Grammatik:** bis zu zwei Schrägstriche (Host und Namespace), Tag und optional Digest. Länge bleibt bei 100 Zeichen, Digest nur mit gültigem `sha256:`-Hexwert.
- **Cloud-Sperre bleibt pauschal:** Jede Kennung mit `cloud` wird weiterhin verworfen, auch wenn dadurch einzelne harmlose Namen entfallen. Das erhält die bisherige Sicherheitsgrenze.

## Fehlgeschlagene Wege

Noch keine Umsetzung in dieser Teilphase. Die frühere Annahme aus Beta G2, Kennungen mit Schrägstrich seien ausgenommen, wird durch diesen Auftrag gezielt ersetzt; die alte Einschränkung bleibt in historischen Dokumenten unverändert.

## Fehler und Lösungen

- **Kompatibilitätsfehler bestätigt:** `valid` in `core/local.ts` erlaubt keinen Schrägstrich. Dieselbe Lücke besteht in `modelId` (`shared/api.ts`), `shared/onboarding.ts`, `core/roster.ts` und `ui/team.tsx`. Lösung in Teilphase 2 durch providerabhängige Validierung mit gemeinsamer Hilfsdatei.
- **Keine Deduplizierung:** `discover` kann dieselbe LM-Studio-Instanzkennung mehrfach in die Liste aufnehmen, wenn sie in mehreren Einträgen erscheint. Lösung in Teilphase 2 durch eindeutige, sortierte Modellliste.

## Gemeinsame Änderungen

Voraussichtlich keine Änderung an Datenbankschema, IPC, `core/main.ts`, Abhängigkeiten oder anderen Anbietern. Die gemeinsame Datei `shared/api.ts` und eine Zeile in `ui/team.tsx` werden für die providerabhängige Profilprüfung benötigt; Abstimmung mit dem Integrationsverantwortlichen steht aus.

## Sicherheit

Text für SECURITY.md (vorläufig): Lokale Modellkennungen sind auf 100 Zeichen und druckbares ASCII mit den dienstspezifischen Trennzeichen begrenzt. Pfadsegmente, Steuerzeichen und externe Umleitungen werden abgelehnt. Modelle mit `cloud`, `remote_host` oder `remote_model` bleiben ausgeschlossen. Es gibt keine Downloads und keine Änderung an LM-Studio-Einstellungen.

## Tests

Noch keine neuen Tests in Teilphase 1. Geplant in Teilphase 3:

- Einheitliche Prüfung gültiger und ungültiger Kennungen für Ollama und LM Studio (Schrägstrich, Tag, Digest, Variante, Instanz, Pfade, Steuerzeichen, Länge, Cloud).
- Erkennung mehrerer gleichzeitig geladener LM-Studio-Modelle und -Instanzen; Ollama mit Namensraum.
- Verschwundene und geänderte Kennungen: exakter Abgleich, kein Aufruf eines ähnlichen oder neu gelisteten Modells.
- Unterschiedliche Antwortformate: Ollama-NDJSON und LM-Studio-SSE mit Rollen-, leeren, Nutzungs- und Abschlussereignissen.
- Profilkette: Schema, Import/Export, `Roster.save`, Onboarding, `capabilities`, Harness und `Providers.invoke` bis zum JSON-Body.
- Wechselwirkungen mit LOCAL-TIMEOUTS: langsame Erkennung, Inaktivität mit Keep-alives, parallele Modelle, Aufräumen von Timern und Streams.

## Offen

- Teilphase 2: Implementierung der gemeinsamen Validierung und Anpassung der genannten Stellen.
- Teilphase 3: Tests, Build, vollständige Suite, Abschlussdokumentation und Übergabe an Claude NEXUS 1.
- Echte Ollama-/LM-Studio-Dienste, Windows, macOS und Elektron-Oberfläche werden nicht geprüft (keine echten Modellaufrufe).
- LM Studio dokumentiert keinen vollständigen Zeichensatz für `key`; NEXUS unterstützt eine strenge Teilmenge. Kennungen über 100 Zeichen bleiben wie bisher ausgeschlossen. Mehrfache Schrägstriche in LM-Studio-Schlüsseln werden nicht unterstützt, weil sie nicht offiziell belegt sind.

## Übergaben

- **Claude NEXUS 1:** Übernimmt die Prüfung und Integration des Branches `freebuff/local-model-discovery`. Die angepasste Kette und die endgültige Testliste stehen nach Teilphase 3 in dieser Datei.
