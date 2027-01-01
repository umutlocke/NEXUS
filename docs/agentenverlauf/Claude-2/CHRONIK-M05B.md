---
titel: "Chronik M05b"
agent: Claude 2
chat: NEXUS 2
kennung: M05b
aktualisiert: 2027-01-01
tags: [nexus, agentenverlauf, claude-2, m05]
---

# Chronik · M05b

Zur [Aufgabe](Aufgaben/M05b.md) und zur [Übergabe](../../uebergaben/M05B.md).

## 01.01.2027 · Untersuchung und Umsetzung

- Gemeinsamer Arbeitsauftrag vor Beta 8 begonnen, nachdem die [Upgrade-Abnahme mit Schema 9](CHRONIK-K09C.md) fertig war.
- Fünf Fälle am unveränderten Code mit eigenen Leerlaufprozessen nachgestellt. In vier davon lief ein Unterprozess ohne Meldung weiter.
- Gemessen, wie schnell Windows Prozess-IDs neu vergibt und ob `taskkill` dabei fremde Prozesse trifft. Das war in keinem Versuch der Fall.
- Gedächtnis für Unterprozesse, Nachkontrolle und einen zweiten Abfrageweg umgesetzt. Am laufenden Programm geprüft.
- Eine Lücke bleibt und ist als Grenze beschrieben: Zwischenprozesse, die nur Augenblicke leben.

## 01.01.2027 · Prozessabfrage unter Last

- Claude 1 und Claude 3 meldeten zwei Tests, die unter Last eine leere Prozessliste sahen. In über 900 Abfragen und 15 Testläufen ließ sich das nicht nachstellen, die Ursache ist nicht belegt.
- Unvollständige Listen erkennt NEXUS jetzt trotzdem: Fehlt ein Prozess, der laut System noch lebt, gilt die Antwort als „keine Auskunft“.
