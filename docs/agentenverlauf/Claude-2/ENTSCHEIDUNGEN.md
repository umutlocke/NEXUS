---
titel: "Entscheidungen"
agent: Claude 2
chat: NEXUS 2
hauptchat: NEXUS 1
plattform: Claude Code
aktualisiert: 2026-12-29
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

E9 ändert die Bedienung. Der Nutzer wurde im Abschlussbericht darauf hingewiesen.
