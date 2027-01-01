# Bereitschaftsbericht · Beta 8

Stand 02.01.2027, `main` aef8322, Schema 10. Erstellt von Claude NEXUS 1. Die Freigabe erteilen die Entwickler.

## Ergebnis

**Der Code ist bereit für eine interne Beta 8 unter Windows.** Die Versionsnummer ist noch nicht gesetzt, und zwei Entscheidungen stehen aus.

| Ziel | Bewertung | Grund |
|---|---|---|
| Interne Beta, Windows x64 | bereit, sobald Nummer und Paketlauf vorliegen | Alle automatischen Prüfungen und die Upgrade-Matrix bestanden |
| Interne Beta, macOS Intel und Apple Silicon | bereit mit Einschränkung | Tests, Paketstart und Neustart auf GitHub bestanden. Niemand hat das Programm dort von Hand bedient |
| Öffentliche Verteilung | **nicht bereit** | Pakete sind nicht signiert und nicht notarisiert, die persönlichen Abnahmen fehlen |

## Entscheidungen der Entwickler

| Nr. | Frage | Empfehlung |
|---|---|---|
| E1 | Erscheint Beta 8 ohne J08 und J12 bis J15? Die Aufgabenliste führt sie unter Beta 8 | Ja. J12 ändert das Schema, danach wären Matrix und Abnahme zu wiederholen. Diese Aufgaben passen in Beta 9 |
| E2 | Bleibt die Grenze P5 aus [M05b](../uebergaben/M05B.md)? Ein Unterprozess bleibt unerkannt, wenn sein Zwischenprozess nur Augenblicke lebte | Ja, als bekannte Grenze. Ein Windows-Job-Objekt würde beim Ende von NEXUS auch gewollte Programme beenden |
| E3 | Signierdienst für Windows und Apple-Zugang | Für eine interne Beta nicht nötig, vor öffentlicher Verteilung zwingend. Beides kann Geld kosten, nichts ist aktiviert |

## Enthalten

Anbieter und Modelle (K03 bis K09), Skills mit Austausch und Sicherung (K10, K11, J11), Worktrees und Projektmanifest (J09, J10), Warteschlange (M07), Langzeitstabilität (M08), Prozesssicherheit (M05b), Arbeitsoberfläche, Nachrichten und Terminal (L01, L03, L05, L07a, L11), lokale Modelle, Projektgedächtnis (OB03), Startseite mit vorbereitetem Update (N03a bis N05c) und der Werkzeugkern ohne Oberfläche (K12a). Einzelheiten stehen im [Integrationsbericht](INTEGRATION-2026-12-30.md).

## Nachweise

| Prüfung | Stand | Ergebnis |
|---|---|---|
| Unit-Tests unter Windows, lokal | 32fa15f, derselbe Code wie `main` | 943 bestanden, 11 übersprungen |
| Oberflächentests, Start, Neustart, Arbeitsspeicher, Last, RAM | 32fa15f | 37 Oberflächentests und alle übrigen bestanden |
| [GitHub Actions](https://github.com/umutlocke/NEXUS/actions/runs/53212995839) auf Windows, macOS Intel und Apple Silicon | 32fa15f | bestanden, mit Paketbau und Paketstart |
| GitHub Actions auf `main` | aef8322 | bestanden, [Lauf 53214916004](https://github.com/umutlocke/NEXUS/actions/runs/53214916004) |
| Upgrade-Matrix | gebautes Paket aus 32fa15f | 20 von 20 Ausgangsständen bestanden, dazu Störfälle, Paketstart und Neustart |
| `npm audit`, ausgelieferte Pakete | aef8322 | keine bekannte Schwachstelle |

## Upgrade-Matrix mit Schema 10

Geprüft am 02.01.2027 unter Windows mit dem gebauten Programm aus 32fa15f und künstlichen Profilen.

| Prüfung | Ergebnis |
|---|---|
| Profilwechsel von 20 Ausgangsständen: 0.8.2, Beta 1 bis 7 und zwölf Entwicklungsstände der Schemas 1 bis 9 | 20 von 20 bestanden. Inhalte, Sicherung, Wiederherstellung, Abbruch und erneuter Start |
| Arbeit über das Upgrade hinweg: Warteschlange, Board, Reviews, Modellwahl, Ausfallprofil, Verbrauch, soweit im Ausgangsstand vorhanden | 20 von 20 bestanden |
| Ältere Version öffnet das neue Profil | Entwicklungsstände ab Schema 1 weisen es ab. 0.8.2 und Beta 1 bis 7 öffnen es ohne Warnung |
| Störfälle: Abbruch vor jedem Schritt, beendetes Programm, voller Datenträger, Sperre, Beschädigung, Schreibschutz | bestanden |
| Paketstart, Neustart mit offenem Terminal, Suche nach Updates | bestanden. Es gibt noch keine Veröffentlichung, ein Download wurde daher nicht geprüft |

Beta 6 und 7 stammen aus den echten Installationspaketen, deren Prüfsummen unverändert sind. Der Installationsassistent selbst lief nicht.

Ein erster Lauf auf einem unsichtbaren Desktop meldete bei Ständen ab Schema 1 „Keine Meldung des Programms“. Das Programm zeigte die richtige Meldung. Die Testhilfe las ein Hilfsfenster von Windows statt des Dialogs und sucht den Dialog jetzt gezielt. Danach lief die gesamte Matrix erneut.

## Offen

**Vor der Verteilung an die Tester**

1. Nummer setzen: `npm version 0.9.0-beta.8 --no-git-tag-version`. Danach Paketlauf und Upgrade mit mindestens 0.8.2, Beta 6, Beta 7 und dem letzten Stand von `main` wiederholen.
2. Anleitung zu Beta 8 schreiben. [BETA.md](../beta/BETA.md) beschreibt noch Beta 7.
3. Den Testern mitteilen: Ein Profil aus Beta 8 nicht mehr mit Beta 7 oder älter öffnen. Diese Versionen warnen nicht.
4. Dateien aus K10, K11 und J11 in einem eigenen Commit mit Prettier formatieren.

**Nur durch Menschen prüfbar**

| Kennung | Inhalt |
|---|---|
| A01, A04 | Praxisberichte beider Entwickler, Abstimmung und Dateivorschlag |
| A02 | Echte Kette aus Codex und Claude Code, kostet Kontingent |
| A03 | Echte lokale Modelle. Die Messung mit Qwen ist für den 02.01.2027 geplant |
| A05, N02 | Upgrade mit dem Installationsassistenten auf einem frischen System, Deinstallation |
| – | Bedienung auf einem Mac, einschließlich Notstopp, Schlüsselbund und Startseite |

## Risiken

- **Rückweg:** 0.8.2 und Beta 1 bis 7 öffnen ein neueres Profil ohne Warnung. Sicher ist nur die automatische Sicherung unter `backups`.
- **Tests unter Last:** Einige Tests starten viele Git-Programme und überschreiten auf einem ausgelasteten Rechner ihr Zeitlimit. Im Leerlauf und auf GitHub bestehen sie. Kein Limit wurde erhöht.
- **Update:** Der Weg von einer signierten Version zur nächsten ist nie mit echten Zertifikaten gelaufen. Unsignierte Versionen installieren nichts selbst.
- **Bewegliche Abhängigkeiten:** `lucide-react`, `playwright`, `vite` und `vitest` stehen auf `latest`. Reproduzierbar ist nur `npm ci`.
- **Zwei ungeklärte Testaussetzer** stehen im [Integrationsbericht](INTEGRATION-2026-12-30.md) unter „Offen“.
