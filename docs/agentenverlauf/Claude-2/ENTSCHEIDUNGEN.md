---
titel: "Entscheidungen"
agent: Claude 2
chat: NEXUS 2
hauptchat: NEXUS 1
plattform: Claude Code
aktualisiert: 2026-12-30
tags: [nexus, agentenverlauf, claude-2]
---

# Entscheidungen

| Nr. | Entscheidung | Begründung | Verworfen |
|---|---|---|---|
| E1 | Belastungstests liegen unter `tests/stress/` und laufen nicht in `npm test` | Sie dauern mehrere Minuten und belegen zeitweise über 1 GB Speicher | Teil des Standardtests |
| E2 | Zeiten sind Messwerte und keine Testgrenzen | Sie hängen vom Rechner ab. Der Test schlägt nur bei Datenverlust, falschen Zuständen, übrigen Prozessen oder wachsendem Speicher fehl | Feste Obergrenzen in ms |
| E3 | D1 bis D5 in M08a nur dokumentiert | Der Auftrag verlangte, größere Probleme zuerst zu dokumentieren | Sofort beheben |
| E4 | Chat zuerst im Datenkern (D1a), dann in der Oberfläche (D1b) | Der Leseweg ließ sich einzeln gegen den vollständigen Verlauf prüfen | Eine gemeinsame Änderung |
| E5 | Bezugspunkt eines Ausschnitts ist die Nachrichten-ID | Das Löschen von Verläufen baut die Datenbank neu auf, Zeilennummern können sich dabei ändern | Zeilennummer |
| E6 | Kein neuer Index und keine Migration | Die Abfragepläne nutzten die vorhandenen Indizes für Raum und Bezug | Zusätzlicher Index |
| E7 | Empfänger mit einer gemeinsamen Abfrage lesen | 121 Einzelabfragen kosteten 4,4 von 4,8 ms. Danach dauerte der ganze Ausschnitt 0,6 ms | Einzelabfragen |
| E8 | Höchstens 121 Nachrichten geladen: 60 davor, die Bezugsnachricht, 60 danach | Der Speicherbedarf hängt nicht mehr von der Länge des Chats ab | Immer weiter anhängen beim Scrollen |
| E9 | Die Ansicht bleibt stehen, wenn jemand ältere Nachrichten liest | Bei fremden Nachrichten sprang sie vorher ans Ende. Eigene Nachrichten führen weiter dorthin | Bisheriges Verhalten |
| E10 | Auftragsliste der Seitenleiste als eigene Komponente mit `memo` | Sie wurde bei jeder Chatnachricht neu gezeichnet, in der Messung rund 69 ms je Nachricht | Liste kürzen |
| E11 | Vergleich beider Stände auf Kopien derselben Testprofile mit demselben Skript | Der Nutzer verlangte identische Testdaten. Die ersten Werte aus M08a stammten aus neu erzeugten Profilen | Vergleich mit den alten Berichtswerten |
| E12 | Graphtexte auf 80 Zeichen kürzen und sichtbare nachladen | Texte machten den größten Teil der 48,5 MiB aus | Nur Abfragen beschleunigen |
| E13 | Graph und Leitstand bleiben im Hauptprozess | Die Datenbank läuft ohne WAL. Ein langer Lesevorgang in einem zweiten Prozess blockiert das Speichern, das nach einer Sekunde fehlschlägt | Hintergrundprozess, wie in D3 zuerst empfohlen |
| E14 | Pause zwischen Aktualisierungen wächst mit der Lesedauer | Kleine Bestände bleiben sofort aktuell | Feste Pause |
| E15 | Nach einer Ablehnung vom Teamserver abgleichen und die eigene Änderung erkennen | Funktioniert mit älteren Servern, kein neues Protokoll | Sonderfall im Server |
| E16 | Korrekturen in fremden Bereichen zuerst als geprüften Vorschlag vorlegen | Der Auftrag begrenzt die Bereiche. Der Nutzer hat beide freigegeben | Ohne Rückfrage ändern |
| E17 | Terminalkorrektur über interne Felder von `node-pty` | Es gibt keine öffentliche Funktion. Fehlen die Felder nach einem Update, geschieht nichts und der Test schlägt fehl | `kill()` nach dem Ende, weil es eine neu vergebene Prozessnummer treffen kann |
| E18 | `letters-ui` läuft in einem normal zeichnenden Fenster | Das versteckte Fenster verfälschte die Reihenfolge der Ereignisse | Grenzwert für Sprünge anheben |
| E19 | M08e auf eigenem Branch `claude/m08e-abschlussmessung` | Der bisherige Branch soll laut Nutzer für die Integration unverändert bleiben | `claude/m08-performance` fortführen |
| E20 | Verlauf der Seitenleiste in Schritten von 100, der ausgewählte Auftrag ist immer dabei | Gleiches Muster wie „Wissen“ | Virtuelle Liste |
| E21 | D4 nur gemessen | Migrationen brauchen eine Freigabe, übliche Karten sind nicht betroffen | Verlauf eigenmächtig in eine Tabelle auslagern |
| E22 | D4 zurückgestellt und als offene Leistungsoptimierung in die Roadmap aufgenommen | Entscheidung des Nutzers vom 30.12.2026. Übliche Karten sind nicht betroffen | Umbau mit Migration |

E9 ändert die Bedienung. Der Nutzer wurde im Abschlussbericht darauf hingewiesen.
