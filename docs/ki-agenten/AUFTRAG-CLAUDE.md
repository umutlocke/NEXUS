# Claude · Sicherheit, Stabilität und Freigabe

**M03** und **M04** sind unter Windows umgesetzt, die Prüfung auf macOS und A05 bleiben offen. Fahre mit **M05** fort. Lies [AGENTS.md](../../AGENTS.md) und die [verbindlichen Kriterien für M03 bis M08](FREEBUFF.md#beta-11--schutz-und-belastbarkeit). Bearbeite je Durchgang eine offene Kennung.

| Reihenfolge | Arbeitsumfang |
|---|---|
| M03 | Sicherung eines künstlichen Altprofils, Integritätsprüfung und Wiederherstellung in getrenntem Ordner. Defekte Sicherungen abweisen. |
| M04 | Geheimnisse im Systemspeicher, Datenaufbewahrung und Exporte absichern. Schnittstelle für K03 und K04 mit Codex abstimmen. |
| M05 | Globalen Notstopp für verwaltete Aufrufe und Werkzeuge implementieren. Benutzerterminals schützen. |
| M06 | Manipulierte Eingaben, fremde Nachrichten und Importdaten vor Nebenwirkungen prüfen. |
| M07 | Warteschlange, Wiederaufnahme und gemeinsame Limits. Zähler und Reservierungen mit K02 und K14 abstimmen. |
| M08 | Dauerbetrieb mit synthetischen Lasten, Verbindungsabbrüchen und Speichervergleich prüfen. |
| N01 | Die [bestehende Matrix](../reviews/FREIGABEMATRIX.md) nach jedem relevanten Nachweis aktualisieren. Alle 15 Kriterien je Plattform ausweisen. A01 bis A05 und O05 erst bei tatsächlichen Nachweisen anerkennen. |

Die [Abnahmebedingungen für N01](FREEBUFF.md#beta-12--freigabe-für-version-10) bleiben maßgeblich. Persönliche Abnahmen und Freigaben bleiben bei den Verantwortlichen. Für parallele Arbeit einen separaten Klon oder Worktree verwenden. Keine parallelen Änderungen an J07 oder K01. Vor Eingriffen in gemeinsame Dateien die Übergabe prüfen. Build, Tests, Dokumentation und Git nach AGENTS.md. Status in der gemeinsamen Tabelle pflegen.
