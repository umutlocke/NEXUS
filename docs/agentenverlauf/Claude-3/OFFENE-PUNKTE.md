---
titel: "Offene Punkte"
typ: offene-punkte
agent: Claude 3
chat: NEXUS 3
hauptchat: NEXUS 1
aufgaben: [M04b, M05, J06, L01]
aktualisiert: 2026-12-29
tags: [nexus, agentenverlauf, claude-3]
---

# Offene Punkte

Stand 29.12.2026 nach [[Git-Verlauf/1b2f06a08466]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/1b2f06a08466865d04d24885e10e315c9e15215f)). Verbindlich ist die [Aufgabenliste](../../ki-agenten/FREEBUFF.md).

## Aus der eigenen Arbeit

| Punkt | Aufgabe | Nächster Schritt |
|---|---|---|
| **Notstopp auf macOS nicht bedient.** `emergency-ui` lief dort nie dokumentiert | [M05](Aufgaben/M05.md) | Auf einem Mac ausführen |
| **Integration der Push-Tests.** Fertig in [[Git-Verlauf/12d6bb756df8]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/12d6bb756df80a21d3e5ba51de22a2388a9d8e63)), nicht in `main`. macOS und Actions nicht geprüft | [J07](Aufgaben/J07.md) | Pull Request öffnen, er startet Actions auf allen Plattformen |
| **Seltene Ausreißer bei Git-Tests.** Einzelne Tests brauchten zwei bis drei Sekunden länger, während andere Sitzungen liefen. In acht Läufen mit Protokoll nicht nachstellbar, Ursache nicht belegt | [J07](Aufgaben/J07.md) | Beobachten, kein pauschal höheres Limit |
| **Extreme Überlast.** In einem von fünf Läufen brachen 32 von 70 Git-Tests ab. Nach der letzten Kürzung nicht wiederholt | [J06](Aufgaben/J06.md) | Beobachten, kein pauschal höheres Limit |
| **Weniger Git-Aufrufe in `syncState`.** Würde App und Tests unter Windows beschleunigen | [J06](Aufgaben/J06.md) | Vorschlag an J09, dem `core/git.ts` derzeit gehört |
| **Gepacktes Programm** nicht selbst geprüft | alle | Durch Paketlauf 27 auf allen drei Plattformen abgedeckt |

## Nächste Aufgabe

**L01** ist Claude 3 zugewiesen und nicht begonnen. Umfang und Grenzen stehen im [Auftrag](../../ki-agenten/AUFTRAG-CLAUDE-3.md). Der Start braucht die Freigabe eines Entwicklers.

## Erledigt seit dem letzten Bericht

- Actions bestätigt M05 auf macOS Intel und mit Lauf [27](https://github.com/umutlocke/NEXUS/actions/runs/52619493296) auch auf Apple Silicon sowie die Git-Tests mit fünf Sekunden unter Windows, siehe [Chronik](CHRONIK.md).
- J07 ist ohne die Lockerung der Prozesserkennung in `main`.
