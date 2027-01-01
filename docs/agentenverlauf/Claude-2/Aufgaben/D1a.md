---
titel: "D1a · Chatverlauf in Ausschnitten lesen"
agent: Claude 2
chat: NEXUS 2
hauptchat: NEXUS 1
plattform: Claude Code
kennung: D1a
status: abgeschlossen
commits: ["957e81669d5f"]
aktualisiert: 2026-12-29
tags: [nexus, agentenverlauf, claude-2, m08, d1]
---

# D1a · Chatverlauf in Ausschnitten lesen

**Anforderung.** D1 beheben, die Verzögerung in langen Chats. Untersucht werden sollten Neuladen ganzer Verläufe, schrittweises Nachladen, UI-Aktualisierungen, Datenbank und Speicher. Nachrichten, Suche und Verknüpfungen mussten erhalten bleiben.

**Umgesetzt**

- `window` in `core/bus.ts` liest höchstens 121 Nachrichten um eine Bezugsnachricht, auch innerhalb eines Threads
- Neuer Kanal `read-window` mit strengem Schema
- `tests/window.test.ts` vergleicht das Blättern in beide Richtungen und jeden Thread mit dem vollständigen Verlauf

**Ergebnis.** 0,6 ms je Ausschnitt, unabhängig von der Länge des Chats. Schema unverändert.

**Prüfung.** Build und 328 Tests in 43 Dateien bestanden.

**Commit.** [[Git-Verlauf/957e81669d5f]], aufgebaut auf [M08a](M08a.md)

**Weiter mit** [D1b](D1b.md). Siehe auch [E4 bis E8](../ENTSCHEIDUNGEN.md).
