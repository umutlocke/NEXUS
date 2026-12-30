# Zweite Gesamtintegration

Begonnen am 30.12.2026 auf Stand 1b2f06a. Verantwortlich: Claude 1 im ausdrücklichen Auftrag eines Entwicklers. Integriert wird in Etappen, jede mit eigenem Pull Request. M08 gehört nicht dazu und folgt getrennt.

## Bestand

| Arbeit | Branch und Stand | Befund | Etappe |
|---|---|---|---|
| J07, Push-Tests | `claude/j07-testlaufzeit` 12d6bb7 | Nur Tests, strengere Prüfung als vorher | 1 |
| K03, OpenAI-API | `codex/k03-api` 64348e2 | Bereit für Direktaufträge | 1 |
| Chatarchiv | `codex/obsidian-chats` 6d0fdfb | Übernommen mit zusätzlicher Sperre | 2 |
| Agentenverläufe | `claude/nexus-1-verlauf`, `claude/m07-ressourcen`, `claude/l01-oberflaeche`, `freebuff/agentenverlauf` | Geprüft, keine privaten Daten gefunden. Claude 3 kommt mit L01, Freebuff 2 mit J08 und J10, Claude 2 mit M08 | 2 bis 4 |
| M07, Warteschlange | `claude/m07-ressourcen` 66fd74a | Bereit | 3 |
| L01, Einrichtung | `claude/l01-oberflaeche` 644f819 | Bereit | 3 |
| J09, Worktrees | `freebuff/j09-worktrees` f0252af | Prüfung ausstehend, bisher nur unter Linux getestet | 4 |
| J08, Konflikte | `freebuff/j08-konflikte` d297d62 | **Quelldateien fehlen.** Nur Dokumente und eine gepackte Patchbeilage | 4, sobald die Quelldateien vorliegen |
| J10, Projektmanifest | `freebuff/j10-projektmanifest` 15f96e7 | **Quelldateien fehlen.** Nur gepackte Patchbeilagen | 4, sobald die Quelldateien vorliegen |
| M08, Dauerbetrieb | `claude/m08-performance` | In Arbeit | Nicht Teil dieser Integration |

Die Beilagen zu J08 und J10 sind lesbar und stimmen mit den dort angegebenen Prüfsummen überein. Freebuff 2 stellt die Quelldateien bereit.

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

## Etappe 2 · Chatarchiv und Agentenverläufe

**Chatarchiv:** Es arbeitet nur lokal, sendet nichts und überschreibt keine bearbeiteten Dateien. Zwei Anpassungen bei der Übernahme:

- Der Vault-Export lehnt einen Vault im Git-Ordner ab, das Chatarchiv tat es nicht. Private Chats hätten in einen Commit gelangen können. Die Sperre ist ergänzt und getestet.
- Derselbe Absatz stand in sieben Dokumenten und führte dort zu Konflikten. Jedes Dokument hat jetzt einen eigenen passenden Text.

**Agentenverläufe:** Claude 1 und Freebuff 1 sind übernommen. Alle Verläufe wurden automatisch nach E-Mail-Adressen, lokalen Pfaden und bekannten Schlüsselformaten durchsucht, ohne Treffer.

**Tests unter Windows:** Build, 404 Tests in 51 Dateien und 12 RAM-Prüfungen bestanden. Der Code der App ist in dieser Etappe unverändert, deshalb entfielen die Oberflächentests. Die Einrichtung der Windows-Aufgabe wurde nicht erneut ausgeführt.
