---
titel: "Offene Punkte"
typ: offene-punkte
agent: Claude 3
chat: NEXUS 3
hauptchat: NEXUS 1
aufgaben: [M04b, M05, J06, L01]
aktualisiert: 2026-12-30
tags: [nexus, agentenverlauf, claude-3]
---

# Offene Punkte

Stand 30.12.2026. Verbindlich ist die [Aufgabenliste](../../ki-agenten/FREEBUFF.md).

## Aus der eigenen Arbeit

| Punkt | Aufgabe | Nächster Schritt |
|---|---|---|
| **Notstopp auf macOS nicht bedient.** `emergency-ui` lief dort nie dokumentiert | [M05](Aufgaben/M05.md) | Auf einem Mac ausführen |
| **Integration der Push-Tests.** Fertig in [[Git-Verlauf/12d6bb756df8]] ([GitHub](https://github.com/umutlocke/NEXUS/commit/12d6bb756df80a21d3e5ba51de22a2388a9d8e63)), nicht in `main`. macOS und Actions nicht geprüft | [J07](Aufgaben/J07.md) | Pull Request öffnen, er startet Actions auf allen Plattformen |
| **Seltene Ausreißer bei Git-Tests.** Einzelne Tests brauchten zwei bis drei Sekunden länger, während andere Sitzungen liefen. In acht Läufen mit Protokoll nicht nachstellbar, Ursache nicht belegt | [J07](Aufgaben/J07.md) | Beobachten, kein pauschal höheres Limit |
| **Extreme Überlast.** In einem von fünf Läufen brachen 32 von 70 Git-Tests ab. Nach der letzten Kürzung nicht wiederholt | [J06](Aufgaben/J06.md) | Beobachten, kein pauschal höheres Limit |
| **Weniger Git-Aufrufe in `syncState`.** Würde App und Tests unter Windows beschleunigen | [J06](Aufgaben/J06.md) | Vorschlag an J09, dem `core/git.ts` derzeit gehört |
| **Gepacktes Programm** nicht selbst geprüft | alle | Durch Paketlauf 27 auf allen drei Plattformen abgedeckt |

## Aus L01

| Punkt | Nächster Schritt |
|---|---|
| **Schemanummer 5** ist auf `claude/m07-ressourcen` ebenfalls vergeben | Integration vergibt die endgültige Nummer |
| **macOS und Actions** nicht geprüft | Pull Request öffnen, er startet Actions |
| **Vorleseprogramm** nicht ausprobiert, nur Beschriftungen, Fokus und Tastatur | Von Hand mit Windows-Sprachausgabe oder VoiceOver prüfen |
| **Leseposition in Chats** springt im Test `letters-ui` zeitweise, auch ohne L01 | Dem Zuständigen für Chats melden |
| **Zeitlimits der Git-Tests.** Unter starker Last scheiterten 6 bis 10 von 400 Tests, auf dem Hauptstand ebenso. Mit 30 Sekunden bestanden alle | Branch aus [J07](Aufgaben/J07.md) integrieren |
| **K03** soll in der Einrichtung nicht von selbst erscheinen | Nach der Integration bewusst entscheiden |

## Aus L03

| Punkt | Nächster Schritt |
|---|---|
| **Anbindung in `ui/app.tsx`** fehlt, die Oberfläche ist in der App noch nicht erreichbar | Nach der Integration von L01 und M07 `main` übernehmen und anbinden, mit NEXUS 1 abgestimmt |
| **Warteschlange aus M07** wird noch nicht angezeigt. „Auftrag stoppen“ würde damit alle Aufträge beenden | Zusammen mit der Anbindung umstellen |
| **macOS, Actions, Vorleseprogramm** nicht geprüft | Nach der Anbindung prüfen |

## Nächste Aufgabe

L03d, die Anbindung. L11 folgt laut Nutzer in einem eigenen Branch und ist nicht begonnen.

## Erledigt seit dem letzten Bericht

- Actions bestätigt M05 auf macOS Intel und mit Lauf [27](https://github.com/umutlocke/NEXUS/actions/runs/52619493296) auch auf Apple Silicon sowie die Git-Tests mit fünf Sekunden unter Windows, siehe [Chronik](CHRONIK.md).
- J07 ist ohne die Lockerung der Prozesserkennung in `main`.
