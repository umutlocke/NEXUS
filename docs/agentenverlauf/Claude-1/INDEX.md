---
titel: "Claude-1 · Verlauf des Hauptchats NEXUS 1"
typ: index
agent: Claude-1
chat: NEXUS 1
kennungen: []
status: laufend
von: 2026-12-28
bis: 2026-12-30
aktualisiert: 2026-12-30
tags: [nexus, agentenverlauf, claude-1]
---

# Claude-1 · Verlauf des Hauptchats NEXUS 1

Projektwissen aus dem Hauptchat NEXUS 1 auf der Plattform Claude Code. Bereinigte Zusammenfassung, kein Chatprotokoll. Verbindlich bleiben die [Aufgabenliste](../../ki-agenten/FREEBUFF.md) und die [Koordination](../../ki-agenten/KOORDINATION.md).

## Inhalt

| Datei | Zweck |
|---|---|
| [Chronik](CHRONIK.md) | Ablauf mit Aufträgen, Ergebnissen und Commits |
| [Entscheidungen](ENTSCHEIDUNGEN.md) | Architektur und Vorgehen mit Begründung und verworfenen Wegen |
| [Fehler und Lösungen](FEHLER-UND-LOESUNGEN.md) | Fehler, Sicherheitslücken, Fehlversuche |
| [Offene Punkte](OFFENE-PUNKTE.md) | Fehlende Nachweise, Abhängigkeiten, Ideen |
| [Forks](FORKS.md) | NEXUS 2, NEXUS 3 und der Seitenchat |

## Aufgaben

| Kennung | Ergebnis |
|---|---|
| [N01](Aufgaben/N01.md) | Freigabematrix, danach Codex-Suche, Q3 und S1 bis S3 |
| [M03](Aufgaben/M03.md) | Profile sichern, prüfen und wiederherstellen |
| [M04](Aufgaben/M04.md) | API-Schlüssel, Löschung, Exportregeln |
| [M05](Aufgaben/M05.md) | Globaler Notstopp |
| [M06](Aufgaben/M06.md) | Schutz vor manipulierten Inhalten |
| [M07](Aufgaben/M07.md) | Warteschlange, Wiederaufnahme und Limits |
| [Integration](Aufgaben/INTEGRATION.md) | J07 und M06 vereint, parallele Entwicklung eingerichtet |
| [Zweite Integration](Aufgaben/INTEGRATION-2.md) | K03, M07, L01, J09 und Chatarchiv in Etappen vereint |
| [Obsidian](Aufgaben/OBSIDIAN.md) | Export, Notizauswahl und Abgleich integriert |

## Übergaben

| An | Inhalt |
|---|---|
| [NEXUS 3](Uebergaben/NEXUS-3-TESTZEITLIMITS.md) | Testzeitlimits der Git-Tests |
| [Codex, K03 bis K05](Uebergaben/K03-SCHLUESSEL-UND-NETZ.md) | Schlüssel, Netzaufrufe, Notstopp |
| [Freebuff 1, J09](Uebergaben/J09-GIT-GRENZEN.md) | Git-Schutz und Worktrees |
| [Claude 1, M07](Uebergaben/M07-NOTSTOPP-UND-LIMITS.md) | Warteschlange, Notstopp und Verbrauchsgrenzen |
| [Alle sechs Agenten](Uebergaben/PARALLELE-ENTWICKLUNG.md) | Ausgangsstand und Regeln |

## Quellen und Lücken

**Erfasster Zeitraum:** 28.12.2026, 12:53 Uhr bis 29.12.2026, 22:44 Uhr (MEZ), dazu diese Dokumentation, [M07](Aufgaben/M07.md) und die [zweite Integration](Aufgaben/INTEGRATION-2.md) bis 30.12.2026.

| Quelle | Verwendung |
|---|---|
| Lokales Sitzungsprotokoll von NEXUS 1 | Alle Aufträge des Benutzers, Zwischenstände, Abschlussberichte. Reicht lückenlos bis zum ersten Auftrag zurück |
| Git-Historie | Commits, Zeiten, Reihenfolge |
| Projektdokumente | Messwerte und technische Einzelheiten |

**Was fehlt oder eingeschränkt ist:**

- **25.12. bis 28.12., 12:53 Uhr.** Diese Zeit gehört nicht zu diesem Chat. Projektstart, Phasen 0 bis 8, Beta 1 bis 7, J01 bis J05, die Umstrukturierung S1 bis S9 und T1 bis T4b sind hier nur über Git und Projektdokumente belegt. Gespräche und Beweggründe dazu liegen nicht vor. Commits mit dem Autor „Claude“ (Struktur S1 bis S9) stammen aus einer anderen Sitzung.
- **Kontextkomprimierung.** Der Chat wurde sechsmal verdichtet, am 28.12. gegen 13:17 Uhr und am 29.12. gegen 16:45, 17:43, 18:46, 20:27 und 21:42 Uhr. Im Arbeitsgedächtnis ging dabei Wortlaut verloren. Das Sitzungsprotokoll enthält ihn noch. Ausgewertet wurden daraus Aufträge, Zwischenstände, Berichte und die Zusammenfassungen, nicht jede einzelne Werkzeugausgabe. Kleine Fehlversuche innerhalb einer Teilphase können daher fehlen.
- **Verdichtung während M07.** Der Chat wurde auch dabei verdichtet. Entscheidungen und Fehler stammen aus der Zusammenfassung, dem Code und den Testläufen.
- **Live-Prüfung vom 28.12.** Der zweite Versuch endete ohne Ausgabe. Die Ursache ist unbekannt, siehe [Fehler und Lösungen](FEHLER-UND-LOESUNGEN.md).
- **Arbeit der Forks nach der Abzweigung** ist nur mit Ergebnis und Commit erfasst. Einzelheiten dokumentieren die Forks selbst.

## Pflege

Nach jeder Teilphase dieses Chats werden Chronik und betroffene Dateien ergänzt. Zeiten sind MEZ. Commit-Links führen zu GitHub, Links der Form `Git-Verlauf/…` funktionieren im Obsidian-Vault. Verweise zwischen Dokumenten sind relativ, damit sie auf GitHub und in jedem exportierten Projektstand funktionieren.
