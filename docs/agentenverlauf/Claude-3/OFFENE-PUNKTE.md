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
| **Apple Silicon nicht bestätigt.** Die Prozesserkennung ist auf macOS Intel belegt. Für arm64 stellte GitHub in den Läufen 21, 22 und 25 keinen Rechner bereit | [M05](Aufgaben/M05.md) | Ergebnis für arm64 in [Lauf 27](https://github.com/umutlocke/NEXUS/actions/runs/52619493296) zum Hauptstand prüfen, bei dieser Dokumentation noch in der Warteschlange |
| **Notstopp auf macOS nicht bedient.** `emergency-ui` lief dort nie dokumentiert | [M05](Aufgaben/M05.md) | Auf einem Mac ausführen |
| **Push-Tests an der Zeitgrenze.** Auf [[Git-Verlauf/1b2f06a08466]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/1b2f06a08466865d04d24885e10e315c9e15215f)) überschritten unter Windows in vier vollständigen Läufen 3, 1, 2 und 0 Tests fünf Sekunden, während andere Sitzungen liefen. Betroffen: zwei J07-Tests in `tests/clone.test.ts` und der Test zum Push-Ziel in `tests/hostile-git.test.ts` | J07, [J06](Aufgaben/J06.md) | Vorbereitung und Git-Aufrufe kürzen, kein pauschal höheres Limit. Noch nicht beauftragt |
| **Extreme Überlast.** In einem von fünf Läufen brachen 32 von 70 Git-Tests ab. Nach der letzten Kürzung nicht wiederholt | [J06](Aufgaben/J06.md) | Beobachten, kein pauschal höheres Limit |
| **Weniger Git-Aufrufe in `syncState`.** Würde App und Tests unter Windows beschleunigen | [J06](Aufgaben/J06.md) | Vorschlag an J09, dem `core/git.ts` derzeit gehört |
| **Gepacktes Programm** nicht selbst geprüft | alle | Durch die Paketläufe 22 und 25 für Windows und macOS Intel abgedeckt |

## Nächste Aufgabe

**L01** ist Claude 3 zugewiesen und nicht begonnen. Umfang und Grenzen stehen im [Auftrag](../../ki-agenten/AUFTRAG-CLAUDE-3.md). Der Start braucht die Freigabe eines Entwicklers.

## Erledigt seit dem letzten Bericht

- Actions bestätigt M05 auf macOS Intel und die Git-Tests mit fünf Sekunden unter Windows, siehe [Chronik](CHRONIK.md).
- J07 ist ohne die Lockerung der Prozesserkennung in `main`.
