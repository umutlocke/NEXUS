# Zweite Gesamtintegration

Begonnen am 30.12.2026 auf Stand 1b2f06a. Verantwortlich: Claude 1 im ausdrücklichen Auftrag eines Entwicklers. Integriert wird in Etappen, jede mit eigenem Pull Request. M08 gehört nicht dazu und folgt getrennt.

## Bestand

| Arbeit | Branch und Stand | Befund | Etappe |
|---|---|---|---|
| J07, Push-Tests | `claude/j07-testlaufzeit` 12d6bb7 | Nur Tests, strengere Prüfung als vorher | 1 |
| K03, OpenAI-API | `codex/k03-api` 64348e2 | Bereit für Direktaufträge | 1 |
| K04, Anthropic-API | `codex/k04-anthropic` 9d7f4e4 | Übernommen, nachträglich beauftragt | K04 |
| Chatarchiv | `codex/obsidian-chats` 6d0fdfb | Übernommen mit zusätzlicher Sperre | 2 |
| Agentenverläufe | `claude/nexus-1-verlauf`, `claude/m07-ressourcen`, `claude/l01-oberflaeche`, `freebuff/agentenverlauf` | Geprüft, keine privaten Daten gefunden. Claude 3 kommt mit L01, Freebuff 2 mit J08 und J10, Claude 2 mit M08 | 2 bis 4 |
| M07, Warteschlange | `claude/m07-ressourcen` 66fd74a | Übernommen, Oberfläche angepasst | 3 |
| L01, Einrichtung | `claude/l01-oberflaeche` 644f819 | Übernommen | 3 |
| J09, Worktrees | `freebuff/j09-worktrees` f0252af | Übernommen, drei Lücken geschlossen | 4 |
| J08, Konflikte | `freebuff/j08-konflikte` 11de77a | **Zwei von zehn Quelldateien fehlen:** `core/git.ts` und `tests/git.test.ts` | Offen |
| J10, Projektmanifest | `freebuff/j10-projektmanifest` f5790f0 | Übernommen, zwei Lücken geschlossen | 5 |
| M08, Dauerbetrieb | `claude/m08-performance` | In Arbeit | Nicht Teil dieser Integration |

Die Beilagen zu J08 und J10 sind lesbar und stimmen mit den dort angegebenen Prüfsummen überein. Freebuff 2 hat die Quelldateien am 30.12.2026 nachgeliefert, bei J08 noch unvollständig.

## Etappe 1 · J07-Tests und K03

Beide Branches ließen sich ohne Konflikt zusammenführen.

**Geprüft an K03:**

- Festes Ziel ohne Weiterleitungen, Antwort begrenzt, Schlüssel nur innerhalb von `secrets.use`, keine Fehlertexte des Anbieters.
- Freigabe nur für die Sitzung nach Rückfrage im Hauptprozess. Notstopp, Schlüsselwechsel und Neustart entziehen sie.
- Direktaufträge brauchen ein Profil mit Modell sowie die Rechte für Internetzugriff und kostenpflichtige Modelle. Der Standard ist „verboten“.
- Chat, Board und Dateivorschläge können die API nicht aufrufen.
- Die API gilt nicht als lokal und erhält keine Obsidian-Notizen, auch nicht über Folgefragen.
- Ein gesetztes USD-Limit verhindert den Start, weil die API keine Kosten meldet.
- Kein neues Datenbankschema. Bestehende Profile bleiben unverändert.

**Hinweis zu bestehenden Profilen:** „Kostenpflichtige Modelle“ war bisher ein Recht ohne Wirkung. Wer es schon erlaubt hat, erlaubt damit jetzt die API. Schlüssel, Freigabe der Sitzung und ein eigenes Profil sind trotzdem nötig.

**Tests unter Windows:** Build, 401 Tests in 50 Dateien ohne Zeitüberschreitung, `openai-ui`, `capabilities-ui`, `secrets-ui`, `profiles-ui`, `usage-ui`, `emergency-ui` und `vault-ui` bestanden. Kein echter API-Aufruf.

**Übernahme:** Seit dem 30.12.2026 in `main` mit [Pull Request 3](https://github.com/umutlocke/NEXUS/pull/3), Commit 005cf40. GitHub teilte den Prüfungen über eine Stunde lang keinen Rechner zu, auch nicht nach einem Neustart. Ein Entwickler gab die Übernahme deshalb ohne diese Ergebnisse frei. Für macOS steht der Nachweis aus, der Lauf auf `main` holt ihn nach.

## Etappe 2 · Chatarchiv und Agentenverläufe

**Chatarchiv:** Es arbeitet nur lokal, sendet nichts und überschreibt keine bearbeiteten Dateien. Zwei Anpassungen bei der Übernahme:

- Der Vault-Export lehnt einen Vault im Git-Ordner ab, das Chatarchiv tat es nicht. Private Chats hätten in einen Commit gelangen können. Die Sperre ist ergänzt und getestet.
- Derselbe Absatz stand in sieben Dokumenten und führte dort zu Konflikten. Jedes Dokument hat jetzt einen eigenen passenden Text.

**Agentenverläufe:** Claude 1 und Freebuff 1 sind übernommen. Alle Verläufe wurden automatisch nach E-Mail-Adressen, lokalen Pfaden und bekannten Schlüsselformaten durchsucht, ohne Treffer.

**Tests unter Windows:** Build, 404 Tests in 51 Dateien und 12 RAM-Prüfungen bestanden. Der Code der App ist in dieser Etappe unverändert, deshalb entfielen die Oberflächentests. Die Einrichtung der Windows-Aufgabe wurde nicht erneut ausgeführt.

## Etappe 3 · M07 und L01

**Konflikte:** Nur die Liste gesperrter Kanäle in `core/main.ts` und der doppelt vorhandene Agentenverlauf von Claude 1. Dort gilt der neuere Stand aus M07.

**Schema 6:** M07 und L01 hatten beide die Nummer 5 mit unterschiedlichen Tabellen vergeben. Beide ergänzen nur Tabellen. Vor der Aktualisierung sichert NEXUS das bisherige Profil, `backup-ui` und `schema` prüfen den Weg von einem Altprofil.

**Oberfläche:** Neue Direktaufträge, Folgefragen und Chatnachrichten lassen sich absenden, während etwas läuft. Ein wartender Auftrag zeigt seinen Wartegrund und keine fremde Vorschau. `queue-ui` prüft beides.

**K03 und M07 zusammen:** Verliert ein wartender API-Auftrag das Kostenrecht oder wird die API abgeschaltet, startet er nicht. `openai` prüft beide Fälle. Chat, Board und Dateivorschläge lehnen die API weiter ab, sie wird nie automatisch wiederholt.

**Geänderter Test:** M07 fragt vor dem Fortsetzen nach, wenn ein abgebrochener Online-Aufruf bereits Kontingent verbraucht haben kann. `board-ui` beantwortete diese Rückfrage nicht und blieb hängen. Der Test prüft jetzt den Warntext und bestätigt ihn.

**Tests unter Windows:** Build, 462 Tests in 54 Dateien, 23 Oberflächentests, `smoke`, `beta-run`, `ram`, Lasttest und 12 RAM-Prüfungen bestanden. Ein früherer Lauf neben Lasttests anderer Agenten meldete drei Zeitüberschreitungen in Git-Tests. Das Limit blieb unverändert. Nicht gestartet: `codex-store-ui` und `beta-upgrade` (brauchen ein gebautes Programm) sowie `continue` (echtes Kontingent).

**Übernahme der Etappen 2 und 3:** Seit dem 30.12.2026 in `main` mit [Pull Request 4](https://github.com/umutlocke/NEXUS/pull/4), Commit 6a5b953, ebenfalls nach Freigabe durch einen Entwickler ohne Ergebnisse von GitHub. Für macOS steht der Nachweis aus.

## Etappe 4 · J09

**Bei der Prüfung geschlossen:**

- **Eigene Sperre:** Worktree-Aktionen warteten nicht auf andere Git-Aktionen desselben Projekts. Beide teilen sich jetzt eine Sperre, mit Test.
- **Ignorierte Dateien:** Git löscht sie beim Entfernen eines Worktrees ohne Hinweis mit. Die Vorschau nennt sie jetzt. Kommen danach neue hinzu, verfällt die Bestätigung.
- **Tabelle außerhalb der Schemaaktualisierung:** Sie entsteht jetzt in derselben Transaktion wie alle anderen. Schema 7 statt 5.

**Tests:** Angepasst sind das Überschreiben der versteckten Datei `.git` unter Windows und die feste Schemanummer. Ein langer Test ist auf drei verteilt.

**Tests unter Windows:** Build, 476 Tests, 24 Oberflächentests mit `worktrees-ui` und `project-ui`, `smoke`, `beta-run`, `ram`, Lasttest und 12 RAM-Prüfungen bestanden. Ein erster voller Lauf meldete drei Zeitüberschreitungen in Git-Tests, die Wiederholung keine. Diese Tests liegen unter Last nah am Limit von fünf Sekunden.

**Übernahme:** Seit dem 30.12.2026 in `main` mit [Pull Request 5](https://github.com/umutlocke/NEXUS/pull/5), Commit b00cfc5, nach Freigabe durch einen Entwickler ohne Ergebnisse von GitHub.

## K04 · Anthropic-API

**Konflikt:** Nur die Liste gesperrter Kanäle in `core/main.ts`.

**Geprüft an K04:**

- **M07:** Wartende Aufträge starten nicht mehr, wenn Kostenrecht oder Freigabe entzogen wurden. Der vorhandene Test läuft jetzt für beide Anbieter. Der Notstopp setzt beide Freigaben zurück.
- **Kosten:** Ein USD-Limit sperrt vor dem Versand, weil die Schnittstelle keine Kosten meldet.
- **Verbrauch:** Eingabe, Cache und der letzte gemeldete Ausgabewert werden summiert. Ohne Abschluss bleibt der Verbrauch unbekannt.
- **L03:** Die Dateien von `claude/l03-arbeitsoberflaeche` (2a6c73c) übersetzen ohne Fehler zusammen mit K04. Übernommen sind sie nicht.

**Grenze:** Keine echten Aufrufe. Neuere Claude-Modelle senden Denkblöcke, die der Adapter noch ablehnt.

**Tests unter Windows:** Build, 492 Tests in zwei Läufen ohne Zeitüberschreitung, 25 Oberflächentests mit `anthropic-ui`, `smoke`, `beta-run`, `ram`, Lasttest und 12 RAM-Prüfungen bestanden.

**Übernahme:** Seit dem 30.12.2026 in `main` mit [Pull Request 6](https://github.com/umutlocke/NEXUS/pull/6), Commit 38862a0, nach Freigabe durch einen Entwickler ohne Ergebnisse von GitHub. Für macOS steht der Nachweis aus.

## Etappe 5 · J10

Die elf Quelldateien entsprechen der geprüften Patchbeilage. Schema 8 statt 5.

**Bei der Prüfung geschlossen:**

- **Kennung:** In Großbuchstaben galt dieselbe Kennung als eine andere und umging die Prüfung auf Duplikate. Mit Test.
- **Sperre:** Der Export wartet jetzt auf laufende Git-Aktionen desselben Projekts.
- **Reiterzeile:** Mit fünf Reitern lag **Rechte** hinter dem Editor und war nicht anklickbar. `project-ui` hat das gefunden, die Reiter brechen jetzt um.

**Geänderter Test:** Verknüpfungen auf Dateien verlangen unter Windows Adminrechte. Dort prüft der Test dieselbe Sperre mit einer Junction.

**Grenze:** Projekte mit mehr als 2000 Dateien lehnt das Manifest ab. Es zählt auch Ordner, die Git ignoriert, etwa `node_modules`. J10 bleibt deshalb **teilweise**.

**Tests unter Windows:** Build, 482 Tests in zwei Läufen ohne Zeitüberschreitung, 25 Oberflächentests, `smoke`, `beta-run`, `ram`, Lasttest und 12 RAM-Prüfungen bestanden. Nach dem Zusammenführen mit K04 bestanden erneut Build, 498 Tests, `manifest-ui`, `anthropic-ui`, `project-ui` und `worktrees-ui`.

## Offen nach Etappe 5

- **J08:** `core/git.ts` und `tests/git.test.ts` fehlen auf dem Branch. Bis zur Integration laufen Verweise aus dem Verlauf von Freebuff 2 auf `docs/uebergaben/J08.md` ins Leere.
- **GitHub, `main` 38862a0** ([Lauf](https://github.com/umutlocke/NEXUS/actions/runs/52828774918)): macOS Intel bestanden, Apple Silicon und Windows fehlgeschlagen.
- **GitHub, J10 6f39f7f** ([Lauf](https://github.com/umutlocke/NEXUS/actions/runs/52829808211)): beide macOS-Pakete bestanden, Windows fehlgeschlagen.
- **Apple Silicon auf `main`:** Der Editor verdeckt im Projektbereich den Reiter **Rechte**. Der Umbruch der Reiter aus Etappe 5 behebt das.
- **Windows:** Ein Test in `tests/retention.test.ts` überschritt 5 Sekunden, weil er seine Daten einzeln schrieb. Er nutzt jetzt eine Transaktion. Zeitlimit und Prüfungen sind unverändert, die Bestätigung durch GitHub steht aus.
- **M08:** Wird getrennt integriert.
