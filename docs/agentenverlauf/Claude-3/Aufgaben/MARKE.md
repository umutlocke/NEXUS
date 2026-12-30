---
titel: "Markenstrategie"
typ: aufgabe
agent: Claude 3
chat: NEXUS 3
hauptchat: NEXUS 1
aufgaben: []
aktualisiert: 2026-12-30
tags: [nexus, agentenverlauf, claude-3]
---

# Markenstrategie

**Stand:** Vorschlag liegt vor, Entscheidung offen. Ergebnis und Quellen stehen in der [Markenstrategie](../../../planung/MARKENSTRATEGIE.md) auf `claude/markenstrategie`.

## Verlauf

- Der Nutzer beauftragt Analyse, 30 Namen, Kollisionsprüfung und eine Top 5. Umbenennung, Logoänderung und Domainregistrierung sind ausgeschlossen.
- 261 Namen auf freie Domains geprüft, daraus 30 ausgewählt und einzeln recherchiert.
- Zwei zunächst ausgewählte Namen ersetzt: Synedra heißt ein Anbieter für Krankenhaus-IT, Syncordia ist eine frühere US-Softwaremarke und ein Unternehmen im Gesundheitswesen.
- Symkora war anfangs Favorit und schied wegen Synkora aus, einem direkten Wettbewerber mit fast gleichem Klang. Die erste Websuche hatte ihn nicht gezeigt, erst die vertiefte.

## Offen

- Markenregister, Handelsregister und Muttersprachler sind nicht geprüft. TMview lehnt automatische Abfragen ab, das wurde nicht umgangen.
- `docs/README.md` und der [Index](../INDEX.md) verlinken die neuen Dokumente noch nicht. `docs/README.md` ändert nur die Integration, der Index wird auf `claude/l11-bedienkomfort` bearbeitet und würde sonst in Konflikt geraten.

## Tests

Nur Dokumente und eine Skizze, kein Code. Der Build bestand. `npm test` scheiterte in drei vollständigen Läufen an 5 bis 8 von 498 Tests, jeweils nur am Zeitlimit von fünf Sekunden. Betroffen waren Tests mit echten Git-Repositorys. Gleichzeitig lief auf dem Rechner ein Testlauf einer anderen Sitzung.

Einzeln mit einem Prozess bestanden 88 von 90 Tests der betroffenen Dateien. Zwei Fälle in `worktrees.test.ts` (J09) überschritten das Limit weiterhin: „entfernt nur eigene saubere Worktrees“ und „übernimmt in einen zweiten Worktree“. Nächster Schritt: ohne Fremdlast wiederholen und die Tests bei Bedarf kürzen, wie in [J07](J07.md).
