# N01 · Freigabematrix für Version 1.0

Geprüft am 28.12.2026 auf Stand 7736f94 (T4b). Grundlage sind die 15 Kriterien aus [PROJECT_SPEC.md §19](../planung/PROJECT_SPEC.md#19-definition-of-done). Nachgetragen am 29.12.2026 für den integrierten Stand 0e35539 (Kürzel I), einzelne Punkte zu K03, L03 und M07 am 30.12.2026, Upgrade und Störfälle am 01.01.2027. Dieses Dokument sammelt Nachweise. Die Freigabe erteilen die Verantwortlichen.

## Ergebnis

**Empfehlung: noch keine Freigabe für 1.0, weder für Windows noch für macOS.**

| Bewertung | Windows x64 | macOS arm64 und x64 |
|---|---|---|
| Erfüllt | 9 Kriterien (1, 2, 7, 8, 9, 10, 13, 14, 15) | 6 Kriterien (1, 2, 7, 9, 10, 13), auf dem aktuellen Stand nur für x64 belegt |
| Teilweise | 6 Kriterien (3, 4, 5, 6, 11, 12) | 5 Kriterien (4, 11, 12, 14, 15) |
| Nachweis fehlt | keines | 4 Kriterien (3, 5, 6, 8) |

„Erfüllt“ heißt: Die Funktion ist vorhanden und automatisch geprüft. Eine persönliche Abnahme ersetzt das nicht. Davon ist für keine der beiden Plattformen eine dokumentiert.

Die wichtigsten Gründe gegen eine Freigabe:

1. **Rechte sind nur unter Windows und mit simuliertem Modell nachgewiesen.** S1 bis S3 sind behoben. Offen sind die Prüfung auf macOS und der Lauf mit echten Modellen.
2. **Für macOS arm64 fehlt der aktuelle Stand.** Auf macOS x64 bestand der Paketlauf am 29.12.2026 erstmals wieder (Q1).
3. **Echte Anbieter sind auf macOS nie und unter Windows zuletzt am 25.12.2026 dokumentiert geprüft** (A02).
4. **Notstopp (M05), Verbrauch (K02) und Sicherung (M03)** sind umgesetzt, auf macOS aber nicht geprüft.

## Lesart

**Einstufung**

- **Erfüllt**: Funktion vorhanden, automatischer Nachweis auf dieser Plattform.
- **Teilweise**: Ein Teil der Funktion oder des Nachweises fehlt.
- **Nachweis fehlt**: Der Code ist vorhanden, der wesentliche Beleg auf dieser Plattform nicht.

**Nachweise**

| Kürzel | Stand und Datum | Plattform | Inhalt | Herkunft |
|---|---|---|---|---|
| W | 7736f94, 28.12.2026 | Windows 11 x64 | Eigener Lauf, siehe [Prüfprotokoll](#prüfprotokoll-vom-28122026) | Selbst ausgeführt |
| C | b1f76a6, 28.12.2026 | Windows x64, macOS arm64, macOS x64 | [Paketlauf 52280106443](https://github.com/umutlocke/NEXUS/actions/runs/52280106443) mit 230 Tests, 12 RAM-Prüfungen, Last, Beta-Ablauf und Pakettests | Aus [UMSETZUNG.md](../entwicklung/UMSETZUNG.md) übernommen, Protokolle nicht selbst eingesehen |
| I | 0e35539, 29.12.2026 | Windows x64, macOS x64 | [Paketlauf 52606241271](https://github.com/umutlocke/NEXUS/actions/runs/52606241271) mit 376 Tests, 12 RAM-Prüfungen, Last, Beta-Ablauf und sechs Oberflächentests am installierten Paket. Unter Windows zusätzlich 22 lokale Läufe | Selbst ausgelöst und geprüft |
| L1 | 112cd4b, 25.12.2026 | Windows | Vier echte Modellaufrufe: Direktauftrag, Review, Stopp während der Ausgabe, Neustart (Beta A) | Dokumentiert, nicht wiederholt |
| L2 | 771f4e5, 25.12.2026 | Windows | Echte Übergabe Codex an Claude Code mit zufälliger Prüfkennung (`chat-live`) | Dokumentiert, nicht wiederholt |

Bei L1 und L2 ist das Datum das des jeweiligen Commits.

## Matrix

| Nr. | Kriterium | Windows | macOS | Automatische Tests | Fehlt |
|---|---|---|---|---|---|
| 1 | Start auf Windows und macOS | **Erfüllt** · W, C | **Erfüllt** · I nur x64, C | `package.mjs` startet das Paket zweimal | macOS arm64 ab T1, frische Systeme, Upgrade und Deinstallation (N02) |
| 2 | Beliebige Positionen | **Erfüllt** · W, C | **Erfüllt** · I nur x64, C | `positions`, `roster`, `phase3b`, `profiles-ui` | Persönliche Abnahme A01 |
| 3 | Zwei echte KI-Agenten | **Teilweise** · L1, L2 | **Nachweis fehlt** | `harness` und `local` mit simulierten Anbietern | Live-Lauf auf aktuellem Stand (A02), Ollama und LM Studio (A03) |
| 4 | Codex und Claude Code gleichzeitig sichtbar | **Teilweise** · Code | **Teilweise** · Code | `desk-ui` seit 30.12.2026 | Bis zu vier Aufträge gleichzeitig seit M07, mit echten Modellen ungeprüft. Zwei Mitarbeiter und Chat nebeneinander seit L03, unter Windows mit Testanbietern geprüft |
| 5 | Automatische Kommunikation beider Agenten | **Teilweise** · W simuliert, L1, L2 | **Nachweis fehlt** · C nur simuliert | `chat`, `bus`, `harness`, `runner` | Live-Lauf auf aktuellem Stand (A02) |
| 6 | Eingriff über gemeinsamen Chat | **Teilweise** · W | **Nachweis fehlt** | `chat`, `chat-ui` | Neue Nachrichten warten seit M07 in der Warteschlange. Eingriff in den laufenden Ablauf fehlt. `chat-ui` lief nie dokumentiert auf macOS |
| 7 | Terminalbefehle werden ausgeführt | **Erfüllt** · W, C | **Erfüllt** · I nur x64, C | `terminal`, `terminal-ui`, `package.mjs` rechnet im Terminal | WSL und Fish in der App, Vollbild. Gilt für das Benutzerterminal, Agenten führen keine Befehle aus |
| 8 | Graph zeigt tatsächliche Kommunikation | **Erfüllt** · W | **Nachweis fehlt** · C nur Logik | `graph`, `graph-ui` | `graph-ui` auf macOS |
| 9 | Positionen mit anderen Modellen besetzbar | **Erfüllt** · W, C | **Erfüllt** · I nur x64, C | `roster`, `profiles`, `local`, `profiles-ui` | Lokale Modelle echt prüfen (A03) |
| 10 | Nachrichten überstehen Neustart | **Erfüllt** · W, C, L1 | **Erfüllt** · I nur x64, C | `bus`, `harness`, `beta-run`, `package.mjs`, `backup`, `schema`, `backup-ui` | Sicherung unter Windows geprüft (M03, 29.12.2026). Abbruch, Sperre, Schäden und voller Datenträger seit 01.01.2027 unter Windows simuliert (`upgrade-faults`). Offen: macOS und persönliche Abnahme A05 |
| 11 | Prozesse pausieren oder stoppen | **Teilweise** · W, C, L1 | **Teilweise** · C | `harness`, `chat`, `runner`, `beta-run`, `board-ui`, `processes`, `emergency-ui` | Notstopp seit 29.12.2026 unter Windows mit Testprozessen geprüft. Erkennung nach Absturz auf macOS x64 bestätigt (I). Offen: macOS arm64, Bedienung des Notstopps auf macOS, Stopp echter Modellaufrufe. Fortsetzen seit M07 auch für Direktaufträge und Chats (`queue-ui`) |
| 12 | Berechtigungen werden durchgesetzt | **Teilweise** · W | **Teilweise** · C | `rights`, `runner`, `chat`, `project-ui`, `hostile`, `hostile-git`, `hostile-ui` | Codex-Sperre auf macOS und mit echten Modellen prüfen (S2) |
| 13 | Agentenschleifen begrenzt | **Erfüllt** · W, C | **Erfüllt** · I nur x64, C | `chat`, `runner`, `router` | Gemeinsame Grenze für Chat und Board seit 30.12.2026 (M07), unter Windows geprüft (`queue`, `queue-work`, `queue-ui`). Offen: macOS |
| 14 | Fehler transparent | **Erfüllt** · W | **Teilweise** · C | `harness`, `chat`, `beta-run`, `cli-contract` | Echte Ausfälle live prüfen (A02) |
| 15 | Tests und Installationsanleitungen | **Erfüllt mit Mangel** · W | **Teilweise** · C | 237 Unit-Tests, 15 Oberflächen- und Ablaufskripte | Handbuch N06, Anleitung zu Beta 8 |

Namen ohne Endung stehen für `tests/<Name>.test.ts`. Namen mit `-ui` oder `-run` stehen für `tests/<Name>.mjs`.

## Anmerkungen zu den Kriterien

**1 · Start.** Aus 7736f94 wurde lokal ein Windows-Paket gebaut. Die entpackte App bestand Start und Neustart. Der Installer wurde erzeugt, aber nicht ausgeführt. Die Pakete sind unter Windows unsigniert und auf macOS nur ad hoc signiert, nicht notarisiert.

**3 · Anbieter.** Anbindungen bestehen für Codex, Claude Code, Ollama und LM Studio. Auf 7736f94 fand die installierte App Codex nur über den Suchpfad oder `NEXUS_CODEX` und meldete auf dem Prüfrechner sonst „CLI fehlt“. Seit der Nacharbeit vom 28.12.2026 findet sie unter Windows auch die Codex-App aus dem Microsoft Store (`cli-location`).

**4 · Sichtbarkeit.** Beide Anbieterkarten sind gleichzeitig sichtbar, Reviewergebnisse lassen sich nebeneinander stellen ([ui/app.tsx](../../ui/app.tsx)). Ob das Kriterium auch gleichzeitiges Arbeiten verlangt, müssen die Verantwortlichen festlegen. Bis 29.12.2026 lief anwendungsweit höchstens ein Anbieter. Seit M07 sind bis zu vier Aufträge gleichzeitig einstellbar, voreingestellt ist einer.

**6 · Eingriff.** Seit M07 reiht NEXUS Nachrichten ein, während ein Auftrag läuft ([ui/chats.tsx](../../ui/chats.tsx)). In den laufenden Ablauf greifen sie nicht ein. Dafür kann der Benutzer stoppen und danach schreiben.

**11 · Pause und Stopp.** Der Stopp erfasst Direktaufträge, Chats, Board und Dateivorschläge. Klonvorgänge haben einen eigenen Abbruch, Benutzerterminals laufen getrennt. Seit M07 lassen sich auch Direktaufträge und Chats fortsetzen, außer mit Obsidian-Notiz.

**13 · Grenzen.**

| Bereich | Aufrufe | Zeit | Weitere Bremse |
|---|---|---|---|
| Chat-Kette | 2 bis 8, jedes Profil einmal | 30 bis 900 s | Pause bei identischer Antwort |
| Board | 1 bis 20, Standard 9 | 1 bis 3600 s, Standard 600 s | Höchstens 8 Schritte, eine Eskalation, Zyklen werden abgelehnt |

Token- und Kostengrenzen greifen erst nach einer Antwort. Fehlen Kostenwerte bei gesetztem USD-Limit, pausiert die Aufgabe.

## Sicherheits- und Qualitätsprobleme

### Sicherheit

**S1 · P0 · Rechte ohne Wirkung. Behoben am 28.12.2026.** Das Delegationsrecht gilt jetzt für die automatische Übergabe im Chat und den Modellwechsel auf dem Board. Acht Rechte ohne Agentenfunktion und unwirksame Projektregeln sind in der Oberfläche gekennzeichnet. Der Befund zum Board war zu streng: Ohne Prüfprofil verteilt der Benutzer unabhängige Schritte, die Profile tauschen keine Beiträge aus.

Stand auf 7736f94: Abgefragt wurden `online`, `review`, `context`, `contact`, `filesRead` und `filesEdit`. Keine Prüfstelle haben `filesCreate`, `filesDelete`, `terminal`, `processes`, `git`, `installation`, `delegation`, `knowledge` und `paidModels`. Oberfläche und [SECURITY.md](../../SECURITY.md) führen sie als geltende Rechte, M01 steht auf „fertig“.

- Für die meisten dieser Rechte gibt es noch keine Agentenfunktion, die zu sperren wäre.
- Für `delegation` gibt es sie. Mit simulierten Anbietern liefen ein Board-Plan und eine Chat-Kette durch, obwohl Delegation und kostenpflichtige Modelle verboten waren.
- Der Board-Lauf ohne Reviewer startete auch bei verbotenem Kontakt. `core/runner.ts` prüft Kontakt, Kontext und Review nur mit Reviewer.
- Abweichende Projektrechte gelten nur bei Dateivorschlägen. Chat, Board und Direktauftrag nutzen allein die Positionsrichtlinie.

**S2 · P0 · Codex kann lokale Dateien lesen. Unter Windows behoben am 28.12.2026.** Codex startet jetzt ohne Shell- und Bildwerkzeug. `npm run test:codex-tools` weist das mit einem lokalen Ersatz für das Modell nach. Vorher war in dieser Probe jede lokale Bilddatei lesbar. Restrisiken stehen in [SECURITY.md](../../SECURITY.md).

Stand auf 7736f94: Codex startet mit `--sandbox read-only`. SECURITY.md nennt selbst, dass Codex lokal lesbare Daten erreichen kann. Ein Verbot von „Dateien lesen“ ist damit technisch nicht durchgesetzt. Claude Code startet dagegen ohne Werkzeuge. Aus Code und Dokumentation abgeleitet, nicht live geprüft.

**S3 · P1 · Aufträge ohne Profil. Behoben am 28.12.2026.** NEXUS fragt jetzt vor jedem Start ohne Profil nach. Auf 7736f94 startete ein Review über die Auswahl „Standard“ ohne Freigabedialog.

**S4 · P0 · Lokale Daten.** Die SQLite-Daten und ihre Sicherungen sind unverschlüsselt. Sicherung und Migration sind seit dem 29.12.2026 unter Windows umgesetzt (M03). API-Schlüssel liegen seit dem 29.12.2026 verschlüsselt im Systemspeicher, Verläufe sind löschbar (M04, unter Windows geprüft). Der Umgang mit manipulierten Inhalten ist seit dem 29.12.2026 unter Windows geprüft (M06).

**S5 · P2 · Dokumentierte Restrisiken.** Die Pfadprüfung schützt nicht vor gleichzeitigem Austausch durch andere lokale Prozesse. Lokale Git-Filter eines Projekts führt NEXUS seit dem 29.12.2026 nicht mehr aus (M06).

Positiv geprüft: Prozessisolation und Sandbox von Electron, strikte Prüfung der IPC-Daten und Absender, gesperrte Navigation und Fenster sowie eine Content Security Policy sind vorhanden. `npm audit` meldete keine Schwachstelle.

### Qualität

**Q1 · P0 · Keine aktuelle macOS-Prüfung. Für x64 behoben am 29.12.2026.** Der Paketlauf 52606241271 bestand auf macOS x64 und Windows. Für arm64 stellte GitHub keinen Rechner bereit. Der Workflow startet jetzt auch bei Änderungen am Code und bei Pull Requests.

Stand auf 7736f94: Seit b1f76a6 änderten sich mit T1 bis T4b 47 Dateien. Der Lauf 52285653515 zu T1 startete laut [Übergabe](../entwicklung/HANDOVER.md) wegen des Abrechnungslimits nicht. Der Paketworkflow reagiert zudem nur auf wenige Pfade. Änderungen allein in `core/`, `ui/` oder `shared/` lösen ihn nicht aus.

**Q2 · P1 · `smoke` schlug auf 7736f94 fehl. Behoben mit f54082e.** Der Test brach in [tests/smoke.mjs](../../tests/smoke.mjs) Zeile 46 mit Zeitüberschreitung ab. Seit T3 (7378ec6) steht das Feld für Profilvorlagen vor der Positionsauswahl, der Test griff auf das erste Feld zu. Es war ein veralteter Test, kein App-Fehler. Er wählt die Position jetzt über ihre Beschriftung. `smoke` und `npm run test:desktop` bestanden danach unter Windows.

**Q3 · P1 · CLI-Version und Fehlertext. Behoben am 28.12.2026.** NEXUS prüft jetzt die benötigten Optionen und nennt bekannte Fehlerursachen, ohne den Originaltext zu speichern. Stand auf 7736f94: Codex 0.167.0-alpha.3.2 lehnt drei der verwendeten Optionen ab (`--web-search`, `--no-subagents`, `--effort`). Die Statusprüfung meldete diese Version trotzdem als bereit. Scheiterte der Aufruf, zeigte NEXUS nur den Exitcode und einen allgemeinen Hinweis. Codex 0.180.0-alpha.5.1 und Claude Code 2.1.332 akzeptierten alle Optionen.

**Q4 · P1 · Lücken im Paketworkflow.** Nicht enthalten sind `smoke`, `memory-ui`, `board-ui`, `chat-ui`, `graph-ui`, `manual-ui` und `collab-ui`. Für sie gibt es keinen dokumentierten macOS-Lauf.

**Q5 · P1 · Beta 8 nicht abgegrenzt.** Die Version lautet weiter 0.9.0-beta.7. Eigene Anleitung und Upgrade-Test fehlen ([V2 und V3](BETA8-OFFENE-PUNKTE.md)).

**Q6 · P2 · Bewegliche Abhängigkeiten.** `lucide-react`, `playwright`, `vite` und `vitest` stehen auf `latest` ([V4](BETA8-OFFENE-PUNKTE.md)).

## Priorisierung

P0 blockiert die Freigabe. P1 gehört vor die Version 1.0, P2 kann folgen.

| Priorität | Aufgabe | Betrifft | Plattform | Bezug |
|---|---|---|---|---|
| P0 | Codex-Dateisperre mit `test:codex-tools` auf macOS prüfen | 12 | macOS | S2 |
| P0 | Paketlauf wieder ermöglichen und den aktuellen Stand auf beiden Mac-Architekturen prüfen | 1 bis 15 | macOS | Q1 |
| P0 | Echte CLI-Kette nach Kontingentfreigabe abnehmen | 3, 5, 11, 14 | Beide | A02 |
| P0 | Zwei Praxisberichte, Abstimmung und Dateivorschlag persönlich abnehmen | 2, 6, 12 | Beide | A01, A04 |
| P0 | Verbrauch aller Aufrufe erfassen und begrenzen | 13 | Beide | K02 |
| P0 | Sicherung und Wiederherstellung auf macOS prüfen, Störfälle auf beiden Plattformen abnehmen | 10 | Beide | M03, A05 |
| P0 | Notstopp auf macOS und mit echten Modellaufrufen prüfen | 11 | Beide | M05, A02 |
| P0 | Schlüsselbund auf macOS prüfen, Schlüsselsperre mit echten API-Aufrufen nachweisen. K03 bis K05 sind mit Testadapter geprüft | 12 | Beide | M04, K03, K04 |
| P0 | Manipulierte Inhalte auf macOS prüfen | 12 | Beide | M06, A05 |
| P0 | Installation, Upgrade und Deinstallation auf frischen Systemen | 1, 15 | Beide | N02 |
| P0 | Signierung und Notarisierung vor öffentlicher Verteilung. Konfiguration vorbereitet, echte Signatur fehlt | 1 | Beide | N03 |
| P1 | Fehlende Oberflächentests und Pfade in den Paketworkflow aufnehmen | 6, 8, 15 | Vor allem macOS | Q1, Q4 |
| P1 | Bedeutung von „gleichzeitig sichtbar“ festlegen, Ansicht mit echten Modellen testen | 4 | Beide | L03 |
| P1 | Eingriff in einen laufenden Chat | 6 | Beide | Neu |
| P1 | Gemeinsame Grenzen für Chat und Board auf macOS prüfen | 13 | macOS | M07 |
| P1 | Lokale Modelle und durchgängiger Praxistest | 3, 9 | Beide | A03, O05 |
| P1 | Beta-8-Version, Anleitung, Handbuch und dauerhafte Releases. Probelauf des Release-Workflows bestanden, Entwurf fehlt | 15 | Beide | Q5, N04, N06 |
| P2 | Abhängigkeiten festschreiben | 15 | Beide | Q6 |
| P2 | Dokumentierte Restrisiken bei Dateien und Git verringern | 12 | Beide | S5 |

## Persönliche Abnahmen

Im Repository liegt kein ausgefüllter Bericht. Alle Punkte stehen in der [Arbeitsliste](../ki-agenten/FREEBUFF.md) auf „offen“.

| Kennung | Windows | macOS | Vorhandene Grundlage |
|---|---|---|---|
| A01 Praxisberichte | Fehlt | Fehlt | Vorlage in [BETA.md](../beta/BETA.md), automatischer `beta-run` |
| A02 Echte CLI-Kette | Teilweise, L1 und L2 vom 25.12.2026 | Fehlt | Auf aktuellem Stand wiederholen |
| A03 Lokale Modelle | Fehlt | Fehlt | `local.test.ts` mit simulierten Diensten |
| A04 Abstimmung und Datei | Fehlt | Fehlt | `runner`, `rights` und `project-ui` mit Testdaten |
| A05 Upgrade und Wiederherstellung | Fehlt | Fehlt | Früherer Windows-Umstieg von Beta 6 auf 7 dokumentiert. `test:backup` mit künstlichem Altprofil unter Windows. 20 Ausgangsstände am 02.01.2027 mit Schema 10 unter Windows bestanden ([Bericht](BETA8-BEREITSCHAFT.md)). macOS, Installationsassistent und persönliche Abnahme fehlen. |
| O05 Durchgängiger Praxistest | Fehlt | Fehlt | Planung und Zusammenfassung (O01, O02) offen |

## Berücksichtigte Vorarbeiten

- **Codex**: Teambereich T1 bis T4b, Workbench und Paketprüfung. Der Teamserver gehört nicht zu den 15 Kriterien und wurde hier nicht abgenommen.
- **Freebuff**: J01 bis J05, M01 und M02 sind eingerechnet. J06 ist offen, auf GitHub war kein eigener Branch dazu sichtbar.
- **Gegenprüfung R1 bis R7 und V1 bis V5**: aus [BETA8-OFFENE-PUNKTE.md](BETA8-OFFENE-PUNKTE.md) übernommen. Die Mehrfachprüfung zu R7 auf dem Mac ist offen.
- **Branch `brkstm-patch-1`** (8b4823d): nicht zusammengeführt. Seine Dokumente zu RAM und Workbench sind bis auf wenige Zeilen in main enthalten. Der Code wurde nicht im Einzelnen verglichen.

## Prüfprotokoll vom 28.12.2026

Windows 11 x64, Node 26.15.1, Stand 7736f94, ohne Modellaufrufe.

| Prüfung | Ergebnis |
|---|---|
| `npm ci`, `npm audit`, `npm run build` | Bestanden, 0 gemeldete Schwachstellen |
| `npx vitest run` | 237 Tests in 32 Dateien bestanden |
| `node --test tests/ram-checks.mjs` | 12 von 12 bestanden |
| `node tests/load.mjs` | Bestanden |
| Oberflächen und Abläufe mit Testdaten | 13 von 14 Skripten bestanden: memory-ui, board-ui, chat-ui, graph-ui, dashboard-ui, profiles-ui, project-ui, beta-run, beta-ui, beta5-ui, manual-ui, results-ui, collab-ui |
| `smoke` | **Fehlgeschlagen**, auch bei Wiederholung (Q2). Nach der Korrektur bestanden |
| `npm run package:win` | Installer und entpackte App erzeugt |
| Gepackte App | `package.mjs`, `profiles-ui` und `collab-ui` bestanden |
| CLI-Optionen | Mit `--help` geprüft, keine Anfrage an ein Modell (Q3) |
| Rechte | Temporäre Probe mit simulierten Anbietern (S1, S3) |

Nicht geprüft: macOS, Live-Modelle, GitHub-Protokolle, Installation und Upgrade des Installers, `ram.mjs`-Messreihe.
