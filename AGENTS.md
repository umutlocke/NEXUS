# Arbeiten an NEXUS

Diese Regeln gelten für alle Beteiligten, auch für Codex, Claude Code und Freebuff. Andere Anleitungen für Agenten verweisen hierher und wiederholen die Regeln nicht.

## Gemeinsame Dokumente

| Zweck | Datei |
|---|---|
| Aufgabenliste mit Stand und Abnahme, darunter R1 bis R7 | [FREEBUFF.md](docs/ki-agenten/FREEBUFF.md) |
| Weitere offene Befunde aus Reviews | [BETA8-OFFENE-PUNKTE.md](docs/reviews/BETA8-OFFENE-PUNKTE.md) |
| Übergabe zwischen den Beteiligten | [HANDOVER.md](docs/entwicklung/HANDOVER.md) |
| Tatsächlicher Stand und Prüfergebnisse | [UMSETZUNG.md](docs/entwicklung/UMSETZUNG.md) |
| Architektur | [ARCHITECTURE.md](docs/entwicklung/ARCHITECTURE.md) |
| Zielbild | [PROJECT_SPEC.md](docs/planung/PROJECT_SPEC.md) |
| Entwicklungsplan | [ROADMAP.md](docs/planung/ROADMAP.md) |
| Verzeichnisse und Ablageregeln | [Projektübersicht](docs/README.md) |

Trotz ihres Namens ist FREEBUFF.md die einzige Aufgabenliste für alle. Keine zweite Liste anlegen. Die Dateinamen in den folgenden Regeln beziehen sich auf diese Tabelle. CHANGELOG.md, README.md und SECURITY.md liegen im Hauptverzeichnis.

## Regeln

Zwei Entwickler arbeiten am selben Repository. Vor Beginn origin/main abrufen. Eigenständig nachvollziehbare Zwischenstände in getrennten Commits sichern und mit der jeweiligen Teilphase pushen. In HANDOVER.md Ausgangspunkt, Entscheidungen, getestete Wege, Fehler und offene Schritte beschreiben. Vor dem Push prüfen, ob der Remote-Stand noch enthalten ist. Bei Abweichungen die Änderungen beider Entwickler zusammenführen und erneut testen. Keine privaten Chats, lokalen Zugangsdaten oder unbereinigten Debug-Protokolle veröffentlichen.

PROJECT_SPEC.md ist das Zielbild. UMSETZUNG.md dokumentiert den tatsächlichen Stand.
Vor jeder Änderung betroffene CLI- und Bibliotheksverträge prüfen. TypeScript strikt halten. Keine Zugangsdaten, Nutzerverläufe oder lokalen Konfigurationen einchecken. Testadapter nur in Tests verwenden. Modellaufrufe und kostenpflichtige Integrationen nie im Standardtest starten.

Vor einem Commit Build und Tests ausführen. Änderungen, Testergebnisse, Grenzen und nächsten Schritt in UMSETZUNG.md und CHANGELOG.md festhalten. Beim Ausbau der IPC-Brücke SECURITY.md aktualisieren.

Der Nutzer hat den Push nach jeder abgeschlossenen Phase und Teilphase beauftragt. Umfang mit ROADMAP.md abgleichen, offene Abnahmen benennen, Dokumentation aktualisieren, Änderungen prüfen und gemeinsam committen. Danach auf origin/main (https://github.com/umutlocke/NEXUS.git) pushen und die Commit-ID mit git ls-remote origin refs/heads/main gegen HEAD prüfen. Fremde Änderungen erhalten, keinen Force-Push verwenden. Blockierte Pushes als offen melden.
