# Arbeiten an NEXUS

Zwei Entwickler arbeiten am selben Repository. Vor Beginn origin/main abrufen. Eigenständig nachvollziehbare Zwischenstände in getrennten Commits sichern und mit der jeweiligen Teilphase pushen. In HANDOVER.md Ausgangspunkt, Entscheidungen, getestete Wege, Fehler und offene Schritte beschreiben. Vor dem Push prüfen, ob der Remote-Stand noch enthalten ist. Bei Abweichungen die Änderungen beider Entwickler zusammenführen und erneut testen. Keine privaten Chats, lokalen Zugangsdaten oder unbereinigten Debug-Protokolle veröffentlichen.

PROJECT_SPEC.md ist das Zielbild. UMSETZUNG.md dokumentiert den tatsächlichen Stand.
Vor jeder Änderung betroffene CLI- und Bibliotheksverträge prüfen. TypeScript strikt halten. Keine Zugangsdaten, Nutzerverläufe oder lokalen Konfigurationen einchecken. Testadapter nur in Tests verwenden. Modellaufrufe und kostenpflichtige Integrationen nie im Standardtest starten.

Vor einem Commit Build und Tests ausführen. Änderungen, Testergebnisse, Grenzen und nächsten Schritt in UMSETZUNG.md und CHANGELOG.md festhalten. Beim Ausbau der IPC-Brücke SECURITY.md aktualisieren.

Der Nutzer hat den Push nach jeder abgeschlossenen Phase und Teilphase beauftragt. Umfang mit ROADMAP.md abgleichen, offene Abnahmen benennen, Dokumentation aktualisieren, Änderungen prüfen und gemeinsam committen. Danach auf origin/main (https://github.com/umutlocke/NEXUS.git) pushen und die Commit-ID mit git ls-remote origin refs/heads/main gegen HEAD prüfen. Fremde Änderungen erhalten, keinen Force-Push verwenden. Blockierte Pushes als offen melden.
