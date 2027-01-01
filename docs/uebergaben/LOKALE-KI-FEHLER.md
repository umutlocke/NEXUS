# LOKALE-KI-FEHLER · Wiederholung und Fehlermeldungen lokaler Modelle

Branch: `claude/lokale-ki-fehler` · Ausgangspunkt: `freebuff/local-model-discovery` 0adbf6b, zusammengeführt mit `main` 202e7b2
Vorschlag für den Status: fertig. Mit echten Modellen nicht geprüft.
Bereit zur Integration: ja, Code in b95ccea460fb

Die Befunde Z2 und Z3 stammen aus der Prüfung für LOCAL-AI-BENCHMARK. Den Auftrag zur Korrektur gab NEXUS 1.

## Änderungen für den Nutzer

- Nach einer Zeitüberschreitung oder einer gekürzten Antwort fragt NEXUS dasselbe lokale Modell nicht mehr von selbst erneut an. Bisher verdoppelte sich die Wartezeit auf bis zu 6 Minuten.
- Gekürzte Antworten und Speichermangel werden klar benannt, mit einem Hinweis, was hilft.

| Fall | Bisher | Jetzt |
|---|---|---|
| Antwort gekürzt, LM Studio | „LM Studio hat die Verbindung vor dem Ende der Antwort geschlossen.“ | „Die lokale Antwort wurde gekürzt, weil das Token- oder Kontextlimit des Modells erreicht ist. Anfrage kürzen oder das Modell mit mehr Kontext laden.“ |
| Antwort gekürzt, Ollama | „Lokale Antwort fehlgeschlagen oder gekürzt.“ | ebenso |
| Zu wenig Speicher | „Lokaler Dienst nicht verfügbar oder Zugriff verweigert.“ | „Zu wenig Speicher für das lokale Modell. Andere Programme schließen, weniger Kontext einstellen oder ein kleineres Modell laden.“ |

## Verlauf

| Datum | Teilphase | Ergebnis | Commit |
|---|---|---|---|
| 01.01.2027 | Z2, Z3 | Korrektur mit Tests | b95ccea460fb |

## Entscheidungen

| Anlass | Wahl und Begründung | Verworfen |
|---|---|---|
| Was wird nicht wiederholt? | Zeitüberschreitung und Kürzung, erkannt an der Fehlerklasse. Dieselbe Anfrage würde wieder dort enden | Erkennung am Meldungstext |
| Speichermangel | Wird benannt, aber weiter wiederholt. So war der Auftrag abgegrenzt | Ebenfalls ausnehmen, siehe Offen |
| Gekürzte Antwort | Datenstrom bis zum Ende lesen, damit die Tokenzahl im Verbrauch ankommt | Sofort abbrechen. Tokenlimits hätten dann „Verbrauch unbekannt“ gemeldet |
| Texte des Dienstes | Dienen nur zur Auswahl der Meldung | Anzeigen. Sie können Pfade oder Inhalte enthalten |

## Fehlgeschlagene Wege

Sofortiger Abbruch bei `finish_reason: length`, siehe Entscheidungen. Vor dem ersten Commit verworfen.

## Fehler und Lösungen

| Symptom | Ursache | Lösung | Test |
|---|---|---|---|
| Überlastetes Modell bekommt nach 1 Sekunde dieselbe Anfrage | Jeder lokale Fehler galt als wiederholbar | Ausnahme in `core/usage.ts` | `tests/local-errors.test.ts` |
| Irreführende Meldung bei Kürzung | `finish_reason: length` wurde bei LM Studio nicht ausgewertet | Auswertung in `core/local.ts` | ebenso |
| Verbrauch gekürzter Antworten von Ollama fehlte | Abbruch vor dem Lesen der Zähler | Zähler werden gelesen | ebenso |

Ohne die jeweilige Korrektur schlagen die zugehörigen Tests fehl, das ist geprüft.

## Gemeinsame Änderungen

- Nur `core/local.ts` und `core/usage.ts`. Kein Schema, kein IPC, keine Oberfläche, keine Abhängigkeit. `core/queue.ts` ist unverändert.
- Der Inhalt von `freebuff/local-model-discovery` steht seit dem lokalen Routing schon in `main`. Die Zusammenführung mit `main` ergab deshalb genau den Stand von `main`. Mit diesem Branch gilt auch der von Freebuff in Git als übernommen.

## Sicherheit

Text für SECURITY.md: Fehlertexte lokaler Dienste werden nur ausgewertet, um eine passende Meldung zu wählen. Sie werden weder angezeigt noch gespeichert. Gelesen werden höchstens 5 MiB innerhalb der bestehenden Zeitlimits.

Rechte, Freigaben und Zeitlimits sind unverändert.

## Tests

Windows, künstliche Dienste, keine Modellaufrufe.

| Prüfung | Ergebnis |
|---|---|
| Build | Bestanden |
| `npm test` | 703 von 703, davon 8 neu |
| `smoke`, `chat-ui`, `queue-ui`, `manual-ui` | Bestanden |
| Überlasttest aus `claude/local-ai-benchmark` auf diesem Stand | 4 von 4 |

Die vorhandenen Tests zu Zeitlimits, Ausfallprofil und Warteschlange sind unverändert. Beim Ausfallprofil bleibt es bei einer Anfrage und derselben Einordnung. Online-Anbieter werden weiterhin nie automatisch wiederholt.

**Nicht geprüft:** macOS, echtes LM Studio und Ollama. Der Wortlaut ihrer Speicherfehler beruht auf bekannten Formulierungen. Unbekannte Texte führen zur bisherigen allgemeinen Meldung.

## Offen

- Soll auch Speichermangel nicht mehr automatisch wiederholt werden? Empfehlung: ja, weil der Speicher nach einer Sekunde selten frei ist.
- Denken zählt weiter nicht als Fortschritt (Z1). Entscheidung nach einer echten Messung.

## Übergaben

**An NEXUS 1:** Nach der Integration sind Z2 und Z3 in der Übergabe zu LOCAL-AI-BENCHMARK überholt. Ich passe sie dort an.
