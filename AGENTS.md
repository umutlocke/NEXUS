# Arbeiten an NEXUS

PROJECT_SPEC.md ist das Zielbild. UMSETZUNG.md dokumentiert den tatsächlichen Stand.
Vor jeder Änderung betroffene CLI- und Bibliotheksverträge prüfen. TypeScript strikt halten. Keine Zugangsdaten, Nutzerverläufe oder lokalen Konfigurationen einchecken. Testadapter nur in Tests verwenden. Modellaufrufe und kostenpflichtige Integrationen nie im Standardtest starten.

Vor einem Commit Build und Tests ausführen. Änderungen, Testergebnisse, Grenzen und nächsten Schritt in UMSETZUNG.md und CHANGELOG.md festhalten. Beim Ausbau der IPC-Brücke SECURITY.md aktualisieren.
