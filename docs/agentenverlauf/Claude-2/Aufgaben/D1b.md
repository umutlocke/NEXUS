---
titel: "D1b · Lange Chats begrenzt laden und zeichnen"
agent: Claude 2
chat: NEXUS 2
hauptchat: NEXUS 1
plattform: Claude Code
kennung: D1b
status: abgeschlossen
commits: ["85fa43fcd224", "4828aea7a40c"]
aktualisiert: 2026-12-29
tags: [nexus, agentenverlauf, claude-2, m08, d1, d2]
---

# D1b · Lange Chats begrenzt laden und zeichnen

**Anforderung.** Zweiter Teil von D1, zugleich Lösung für D2 (vollständiges Neuladen bei jeder Änderung). Leistung vorher und nachher mit identischen Testdaten belegen.

**Umgesetzt**

- `ui/letters.tsx` hält höchstens 121 Nachrichten, lädt in beide Richtungen nach und behält die Position
- `ui/chats.tsx` hält den Verlauf nicht mehr selbst. Tippen zeichnet keine Nachricht neu
- `ui/manual.tsx` zeigt zuerst die letzten 100 Nachrichten
- `ui/app.tsx`: Auftragsliste der Seitenleiste als eigene Komponente
- `tests/letters-ui.mjs`, `tests/stress/ui.mjs` mit vergleichbarer Messung

**Ergebnis bei 10.000 Nachrichten.** Öffnen 33 statt 2.626 ms, Tippen unter 1 statt 159 ms, Renderer 220 statt 1.036 MiB. [Alle Werte](../../../reviews/M08-STABILITAET.md#lange-chats-nach-der-optimierung)

**D2 genauer.** Eine Nachricht löst weiterhin mehrere Aktualisierungen aus. Jede liest aber nur noch den sichtbaren Ausschnitt.

**Prüfung.** Build, 358 Tests in 46 Dateien, RAM-Prüfungen und 17 Oberflächentests unter Windows bestanden, ein Teil davon auf der Basis von M05. Vor dem Push gab es einen fehlgeschlagenen Lauf, siehe [F8](../FEHLER-UND-LOESUNGEN.md).

**Commits.** [[Git-Verlauf/85fa43fcd224]] (Code) · [[Git-Verlauf/4828aea7a40c]] (Messwerte), zusammengeführt mit M05 [[Git-Verlauf/973d79916e31]] und M06 [[Git-Verlauf/30a831ec7e5c]] ohne Konflikte

Siehe auch [E8 bis E11](../ENTSCHEIDUNGEN.md) und die [Übergabe](../Uebergaben/2026-12-29-M08.md).
