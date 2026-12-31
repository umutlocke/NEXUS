---
titel: "Markenstrategie"
typ: aufgabe
agent: Claude 3
chat: NEXUS 3
hauptchat: NEXUS 1
aufgaben: []
aktualisiert: 2026-12-31
tags: [nexus, agentenverlauf, claude-3]
---

# Markenstrategie

**Stand:** Finalisten sind Quorfold, Tessivara und Polyweft, Entscheidung offen. Die aktuelle Prüfung steht in der [Markenentwicklung](../../../planung/MARKENENTWICKLUNG.md), der [Hörtest](../../../planung/MARKEN-HOERTEST.md) ist vorbereitet und nicht durchgeführt. Ergebnis und Quellen stehen in der [Markenstrategie](../../../planung/MARKENSTRATEGIE.md) auf `claude/markenstrategie`.

## Verlauf

- Der Nutzer beauftragt Analyse, 30 Namen, Kollisionsprüfung und eine Top 5. Umbenennung, Logoänderung und Domainregistrierung sind ausgeschlossen.
- 261 Namen auf freie Domains geprüft, daraus 30 ausgewählt und einzeln recherchiert.
- Zwei zunächst ausgewählte Namen ersetzt: Synedra heißt ein Anbieter für Krankenhaus-IT, Syncordia ist eine frühere US-Softwaremarke und ein Unternehmen im Gesundheitswesen.
- Symkora war anfangs Favorit und schied wegen Synkora aus, einem direkten Wettbewerber mit fast gleichem Klang. Die erste Websuche hatte ihn nicht gezeigt, erst die vertiefte.

## Zweite Phase, 31.12.2026

- DPMA, EUIPO und WIPO über ihre normalen Suchmasken im Browser abgefragt. Keine der drei Marken ist identisch eingetragen.
- **Koorvi** ist für Software in Deutschland und der EU eingetragen. Empfehlung: Koorvio streichen.
- Für Tessivara fällt eine EU-Anmeldung „TESSERA“ von Microsoft auf, für Quorfold die Marken QUOR und Quorvyn.
- **Irrtum bei Nullergebnissen:** TMview und eSearch meldeten „keine Treffer“, obwohl die Marke Koorvi existiert. Bei TMview lief die Suche noch, bei eSearch griff der direkte Link nicht. Seitdem gilt ein Nullergebnis nur mit bestandener Gegenprobe.
- TMview zeigte später eine Sperrseite. Dort wurde nicht weiter gesucht.
- Zwei visuelle Richtungen je Name mit eigens gezeichneten Schriftzügen, geprüft in vier Icon-Größen.

## Wechsel zu Polyweft, 31.12.2026

- Der Nutzer hat Koorvio gestrichen. Begründung in der [Markenentwicklung](../../../planung/MARKENENTWICKLUNG.md).
- **Lücke der ersten Phase:** Mehrere Produkte namens „Weft“ für die Arbeit mit KI-Agenten waren nicht aufgefallen, weil nur nach „Polyweft“ gesucht wurde. Künftig auch die Wortbestandteile suchen.
- Firmennamen in fünf amtlichen oder offiziellen Verzeichnissen geprüft, jeweils mit Gegenprobe.
- [Markenvergleich als PDF](https://github.com/umutlocke/NEXUS/blob/claude/markenstrategie/docs/planung/MARKENVERGLEICH.pdf) mit fünf Seiten, jede Seite angesehen.
- Ein gestrichenes P für Polyweft wurde verworfen, es glich dem Rubelzeichen.
- Sechs Git-Tests am Zeitlimit getrennt an NEXUS 1 übergeben, hier nichts daran geändert. Einzeln ausgeführt lagen alle sechs zwischen 5,0 und 5,8 Sekunden.

## Offen

- Hörtest durch den Nutzer, Prüfung durch einen Fachanwalt, Wahl des Namens.
- Bildzeichen, Slogans und Muttersprachler sind nicht geprüft. Firmennamen fehlen für Österreich, die Schweiz und die USA.
- `docs/README.md` verlinkt die neuen Dokumente noch nicht, das übernimmt die Integration.

## Tests der ersten Phase

Nur Dokumente und eine Skizze, kein Code. Der Build bestand. `npm test` scheiterte in drei vollständigen Läufen an 5 bis 8 von 498 Tests, jeweils nur am Zeitlimit von fünf Sekunden. Betroffen waren Tests mit echten Git-Repositorys. Gleichzeitig lief auf dem Rechner ein Testlauf einer anderen Sitzung.

Einzeln mit einem Prozess bestanden 88 von 90 Tests der betroffenen Dateien. Zwei Fälle in `worktrees.test.ts` (J09) überschritten das Limit weiterhin: „entfernt nur eigene saubere Worktrees“ und „übernimmt in einen zweiten Worktree“. Nächster Schritt: ohne Fremdlast wiederholen und die Tests bei Bedarf kürzen, wie in [J07](J07.md).

## Tests der zweiten Phase

Wieder nur Dokumente und Bilder, kein Code. Ausgangspunkt ist `main` mit L03 und L11. Der Build bestand, `npm test` meldete 512 von 518 bestandenen Tests. Sechs Tests mit echten Git-Repositorys überschritten das Zeitlimit von fünf Sekunden, darunter dieselben Fälle wie in der ersten Phase.

Nach dem Wechsel zu Polyweft bestand der Build erneut. `npm test` meldete 507 von 518 bestandenen Tests. Elf Tests überschritten das Zeitlimit von fünf Sekunden, darunter die sechs bekannten. Auch das ist an NEXUS 1 gemeldet. Code wurde nicht geändert.
