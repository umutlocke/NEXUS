# Arbeiten an NEXUS

Diese Regeln gelten für alle Beteiligten, auch für Codex, Claude Code und Freebuff. Andere Anleitungen für Agenten verweisen hierher und wiederholen die Regeln nicht.

## Gemeinsame Dokumente

| Zweck | Datei |
|---|---|
| Aufgabenliste mit Stand und Abnahme, darunter R1 bis R7 | [FREEBUFF.md](docs/ki-agenten/FREEBUFF.md) |
| Weitere offene Befunde aus Reviews | [BETA8-OFFENE-PUNKTE.md](docs/reviews/BETA8-OFFENE-PUNKTE.md) |
| Zuständigkeit, Abhängigkeiten und Reihenfolge der sechs Agenten | [KOORDINATION.md](docs/ki-agenten/KOORDINATION.md) |
| Branches, Arbeitskopien und Zusammenführung | [BRANCH-STRATEGIE.md](docs/entwicklung/BRANCH-STRATEGIE.md) |
| Übergabedatei je Kennung mit Vorlage | [docs/uebergaben](docs/uebergaben/README.md) |
| Projektgedächtnis mit Obsidian | [PROJEKTGEDAECHTNIS.md](docs/entwicklung/PROJEKTGEDAECHTNIS.md) |
| Zusammengeführte Übergabe | [HANDOVER.md](docs/entwicklung/HANDOVER.md) |
| Tatsächlicher Stand und Prüfergebnisse | [UMSETZUNG.md](docs/entwicklung/UMSETZUNG.md) |
| Architektur | [ARCHITECTURE.md](docs/entwicklung/ARCHITECTURE.md) |
| Zielbild | [PROJECT_SPEC.md](docs/planung/PROJECT_SPEC.md) |
| Entwicklungsplan | [ROADMAP.md](docs/planung/ROADMAP.md) |
| Verzeichnisse und Ablageregeln | [Projektübersicht](docs/README.md) |

Trotz ihres Namens ist FREEBUFF.md die einzige Aufgabenliste für alle. Keine zweite Liste anlegen. Die Dateinamen in den folgenden Regeln beziehen sich auf diese Tabelle. CHANGELOG.md, README.md und SECURITY.md liegen im Hauptverzeichnis.

## Regeln für die parallele Entwicklung

1. Jeder Agent arbeitet ausschließlich auf seinem zugewiesenen Aufgabenbranch und in einer eigenen Arbeitskopie. Vor der ersten Änderung `git fetch origin` ausführen und den Branch prüfen. Stimmt er nicht, nichts ändern und die Abweichung melden.
2. Ausführende Agenten pushen nie direkt auf `main`. Kein Force-Push, kein Umschreiben veröffentlichter Commits, keine fremden Branches löschen.
3. Nach jeder abgeschlossenen Teilphase dokumentieren, committen und auf den eigenen Branch pushen. Danach die Commit-ID mit `git ls-remote origin <Branch>` gegen HEAD prüfen. Blockierte Pushes als offen melden.
4. Vor jedem Commit und vor jeder Zusammenführung `npm run build` und `npm test` ausführen. Fehlgeschlagene Tests nennen, nicht umgehen.
5. Änderungen kommen über Pull Requests nach `main`. Zusammengeführt wird zentral durch einen Integrationsverantwortlichen, den die Entwickler ausdrücklich beauftragen.
6. Änderungen an Datenbankschema, IPC, Sicherheitsarchitektur und Abhängigkeiten vorher koordinieren. Es gilt die [Regel für gemeinsame Dateien](docs/entwicklung/BRANCH-STRATEGIE.md#gemeinsame-dateien).
7. Bestehende Sicherheitsmaßnahmen und Nutzerprofile erhalten. Prüfungen nicht entfernen oder lockern. Aufgabenbranches nie mit einem echten Nutzerprofil starten.
8. Keine kostenpflichtigen Modellaufrufe und keine kostenpflichtigen Dienste ohne Freigabe. Beides nie im Standardtest starten.
9. Fremde und ungesicherte Änderungen erhalten. Bei Konflikten die Arbeit beider Seiten zusammenführen und erneut testen.

## Dokumentation

Während der Arbeit schreibt jeder Agent nur in die [Übergabedatei seiner Kennung](docs/uebergaben/README.md). Dort stehen bearbeitete Teilphasen, Entscheidungen mit Begründung, fehlgeschlagene Wege, Fehler und Lösungen, Testergebnisse, offene Punkte, Abhängigkeiten, Branch mit Commit-IDs und Übergaben an andere Agenten. CHANGELOG.md, UMSETZUNG.md, HANDOVER.md, SECURITY.md, ARCHITECTURE.md, ROADMAP.md, README.md, FREIGABEMATRIX.md und den Status in FREEBUFF.md aktualisiert der Integrationsverantwortliche bei der Zusammenführung.

GitHub ist die verbindliche Quelle. Der Obsidian-Vault ist eine lokale Ansicht davon. Private Vault-Inhalte weder lesen noch verändern noch veröffentlichen, außer der Besitzer beauftragt es ausdrücklich.

PROJECT_SPEC.md ist das Zielbild. UMSETZUNG.md dokumentiert den tatsächlichen Stand.

## Code und Daten

Vor jeder Änderung betroffene CLI- und Bibliotheksverträge prüfen. TypeScript strikt halten. Testadapter nur in Tests verwenden.

Keine Zugangsdaten, Nutzerverläufe oder lokalen Konfigurationen einchecken. Keine privaten Chats oder unbereinigten Debug-Protokolle veröffentlichen.
