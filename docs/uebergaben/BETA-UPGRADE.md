# BETA-UPGRADE · Upgrade, Datenmigration und Datenverlust

Agent: Claude NEXUS 2
Branch: `claude/beta-upgrade-abnahme` · Ausgangspunkt: `main` 6ef8df2 (Schema 8)
Vorschlag für den Status: teilweise. Unter Windows bestehen alle 15 Upgrade-Pfade ohne Datenverlust. macOS, das Upgrade mit dem Installationsassistenten und die Korrektur U2 stehen aus. Betrifft [A05, M03 und N02](../ki-agenten/FREEBUFF.md)
Bereit zur Integration: ja, Stand 3db378a. Spätere Commits ändern nur Dokumente, solange U2 nicht freigegeben ist
Entscheidung nötig: Claude NEXUS 1 zur Wartezeit in `core/backup.ts`, siehe U2

## Änderungen für den Nutzer

Keine Änderung am Programm. Geprüft ist: Profile aus 0.8.2, Beta 1 bis Beta 7 und allen späteren Zwischenständen öffnen sich mit dem aktuellen Stand vollständig. Auch ein Absturz während der Umstellung kostet keine Daten.

## Upgrade-Matrix

Zielstand ist immer das unter Windows x64 gebaute Programm zu 6ef8df2. Es nennt sich noch 0.9.0-beta.7, verwendet aber Schema 8. Beta 6 und Beta 7 stammen aus den vorhandenen Installern, die nur entpackt wurden. Die übrigen Programme sind aus dem genannten Commit gebaut.

| Ausgangsversion | Commit | Schema | Inhalte und Schema | Sicherung und Wiederherstellung | Absturz der Altversion | Neustart | Altversion öffnet das neue Profil |
|---|---|---|---|---|---|---|---|
| 0.8.2 | ecc57b4 | 0 | bestanden | bestanden | bestanden | bestanden | öffnet ohne Warnung, kein Verlust |
| 0.9.0-beta.1 | 1816917 | 0 | bestanden | bestanden | bestanden | bestanden | öffnet ohne Warnung, kein Verlust |
| 0.9.0-beta.2 | bfdc324 | 0 | bestanden | bestanden | bestanden | bestanden | öffnet ohne Warnung, kein Verlust |
| 0.9.0-beta.3 | f537b07 | 0 | bestanden | bestanden | bestanden | bestanden | öffnet ohne Warnung, kein Verlust |
| 0.9.0-beta.4 | 17fbcd7 | 0 | bestanden | bestanden | bestanden | bestanden | öffnet ohne Warnung, kein Verlust |
| 0.9.0-beta.5 | 6ef7e91 | 0 | bestanden | bestanden | bestanden | bestanden | öffnet ohne Warnung, kein Verlust |
| 0.9.0-beta.6 | Installer | 0 | bestanden | bestanden | bestanden | bestanden | öffnet ohne Warnung, kein Verlust |
| 0.9.0-beta.7 | Installer | 0 | bestanden | bestanden | bestanden | bestanden | öffnet ohne Warnung, kein Verlust |
| `main` nach M03a | 99e2e10 | 1 | bestanden | bestanden | bestanden | bestanden | abgewiesen |
| `main` nach K13a | 8387ac6 | 2 | bestanden | bestanden | bestanden | bestanden | abgewiesen |
| `main` nach M04a | af55618 | 3 | bestanden | bestanden | bestanden | bestanden | abgewiesen |
| `main` nach M05 | 973d799 | 4 | bestanden | bestanden | bestanden | bestanden | abgewiesen |
| Branch `claude/m07-ressourcen` | Branchspitze | 5 | bestanden | bestanden | bestanden | bestanden | abgewiesen |
| `main` nach der ersten Integration | 6a5b953 | 6 | bestanden | bestanden | bestanden | bestanden | abgewiesen |
| `main` mit J09 | b00cfc5 | 7 | bestanden | bestanden | bestanden | bestanden | abgewiesen |
| Gegenprobe, gleicher Stand | 6ef8df2 | 8 | bestanden | bestanden, ohne unnötige Sicherung | bestanden | bestanden | entfällt |

In jeder Zeile wurde zusätzlich geprüft, dass die neue Version nicht startet, während die alte dasselbe Profil geöffnet hat.

Schema 5 gab es nie auf `main`. Mehrere Branches verwendeten die Nummer für verschiedene Tabellen. Geprüft ist nur die Fassung aus M07.

### Was „Inhalte und Schema“ umfasst

- **Über die alte App angelegt:** Organisationseinheit, Position mit Rechten, aktives und archiviertes Profil, Chatraum, Aufgaben mit Abhängigkeit, Notizen mit Versionen und Freigabe, archivierte Notiz, Farbschema und Skill-Entwurf. Ab der jeweiligen Version auch Projekt, Projektrecht, Lesezeichen, Projektzuordnung, Verbrauchsgrenze und Einstellungen der Warteschlange.
- **Im Format der alten Version in die Datenbank geschrieben:** Aufträge und Chatnachrichten, weil sie sonst einen Modellaufruf auslösen. Dazu eine Karte mit 200 Verlaufseinträgen, Messwerte, Bewertungen und ein Worktree-Eintrag. Die alte App öffnet und liest diese Daten danach selbst.
- **Vergleich:** jede Zeile jeder alten Tabelle mit allen Spalten, dazu alles, was die Oberfläche über ihre Schnittstelle liest. Erlaubt ist nur die vorgesehene Reparatur unterbrochener Arbeit. Ausgenommen ist die Laufzeitliste gestarteter Programme.
- **Aufbau:** `integrity_check`, `foreign_key_check`, Schemanummer sowie Spalten, Indizes und Auslöser wie in einem neu angelegten Profil. Neue Rechte stehen nach dem Upgrade auf „verboten“.

### Abbruch, Sperre und Schäden

| Prüfung | Ergebnis |
|---|---|
| Prozess endet vor jedem der 49 Schritte von Sicherung und Umstellung | bestanden. Das Profil ist immer vollständig alt oder vollständig neu. In 29 Fällen standen schon geänderte Seiten in der Datei, SQLite nahm sie zurück |
| Gebautes Programm hart beendet, neun Zeitpunkte während Sicherung und Umstellung, Profil mit 60.000 Aufträgen | bestanden, auch der Neustart |
| Kein Platz für die neuen Tabellen (Größenlimit der Datenbank) | bestanden, Datei bytegleich |
| Datenbank dauerhaft gesperrt: exklusiv, schreibend, lesend | bestanden. Meldung statt Start, Datei bytegleich, nach Freigabe normales Upgrade |
| Datenbank 0,4 Sekunden exklusiv gesperrt | **fehlgeschlagen**, siehe U2 |
| Profil aus einer neueren Version | bestanden, abgewiesen und bytegleich |
| Beschädigte Seiten, keine Datenbank, schreibgeschützte Datei | bestanden, abgewiesen und bytegleich |

### Nicht durchführbar oder nicht geprüft

| Prüfung | Grund |
|---|---|
| macOS auf Intel und Apple Silicon | kein Mac verfügbar. `upgrade-faults.mjs` ohne Programmpfad läuft voraussichtlich auch dort, ist aber nicht geprüft |
| Neuer Installer über eine installierte ältere Version | würde die Installation und Verknüpfungen auf diesem Rechner ändern. In GitHub Actions oder einer virtuellen Maschine prüfen (N02) |
| Deinstallation | ausdrücklich ausgeschlossen |
| Automatische Updates, signierte Pakete | gibt es noch nicht |
| Wirklich voller Datenträger, Stromausfall | nur nachgestellt. Ein beendeter Prozess verliert keine Schreibpuffer des Systems, ein Stromausfall schon |
| API-Schlüssel nach dem Upgrade | nur der Verweis in der Datenbank ist geprüft. Die verschlüsselte Datei fasst die Umstellung nicht an |
| Versionen vor 0.8.2 als Programm | keine unterstützte Ausgangsversion. Ein künstliches Profil mit den Tabellen aus 0.3.0 besteht |
| Echte Nutzerprofile | ausgeschlossen, nur künstliche Daten |

## Verlauf

| Datum | Teilphase | Ergebnis | Commit |
|---|---|---|---|
| 01.01.2027 | a · Ausgangsmessung | Der bisherige Test war gegen `main` nicht mehr lauffähig | – |
| 01.01.2027 | b · Programme, Testprofile, Matrix, Abbrüche und Sperren | 15 Pfade und Gegenprobe bestanden, ein Fehler gefunden (U2) | 3db378a |
| 01.01.2027 | c · Übergabe | Matrix und offene Punkte dokumentiert | dieser Commit |

## Entscheidungen

| Anlass | Wahl | Begründung | Verworfen |
|---|---|---|---|
| Für 0.8.2 bis Beta 5 liegt kein Paket vor | Aus den Commits bauen | Die Sperrdatei ist bis auf die Versionsnummer gleich, also entstehen dieselben Abhängigkeiten | Herunterladen, die Artefakte auf GitHub gelten sieben Tage |
| Aufträge und Chats brauchen ein Modell | Zeilen im alten Format schreiben und mit der alten App gegenlesen | Kein Modellaufruf, trotzdem von der alten Version bestätigt | Anbieter in gepackten Programmen nachbilden |
| Woran erkennt man Datenverlust? | Jede Zeile vergleichen | Zählen übersieht gekürzte Texte und geänderte Rechte | Nur Stichproben über die Oberfläche |
| Wann den Prozess beenden? | Vor jedem einzelnen Schritt, dazu am echten Programm | Zufällige Zeitpunkte treffen die kritischen Stellen nicht zuverlässig | Nur zeitgesteuerte Abbrüche |

## Fehlgeschlagene Wege

- Ein kleines Profil stellt sich zu schnell um, um es am echten Programm zu unterbrechen. Erst 60.000 Aufträge ließen genug Zeit.
- Ein Testlauf wartete endlos, weil `taskkill` das Testprogramm einmal nicht beendet hatte. Der Test beendet den Prozess jetzt zusätzlich direkt.

## Fehler und Lösungen

| Kennung | Symptom | Ursache | Stand |
|---|---|---|---|
| U1 | `beta-upgrade.mjs` schlägt gegen `main` fehl | Der Test verlangte exakt gleiche Objekte. Inzwischen gibt es zusätzliche Rechte und ein Feld je Chatraum, außerdem öffnet NEXUS die letzte Ansicht wieder | behoben. Der Test verlangt jeden alten Wert und prüft neue Rechte gesondert |
| U2 | NEXUS startet nicht, wenn eine andere Verbindung das Profil beim Upgrade kurz exklusiv sperrt. Dreimal von drei nachgestellt, kein Datenverlust | `backupBeforeUpgrade` bricht nach 29 ms ab, `core/history.ts` wartet eine Sekunde | offen, Korrektur liegt unten bereit und bestand lokal dreimal von drei. Anfrage an Claude NEXUS 1 gestellt |
| U3 | Bei gesperrter oder fremder Datei zeigt die Meldung englischen Text („database is locked“, „file is not a database“) und rät zu Speicherplatz und Schreibrechten | `core/main.ts` gibt Meldungen von SQLite unverändert weiter | offen, Vorschlag für die Integration |
| U4 | Versionen bis Beta 7 öffnen ein neueres Profil ohne Warnung | Die Prüfung der Schemanummer kam erst mit M03 | nicht nachträglich lösbar. Im Test ging nichts verloren. Nach der Rückkehr zur neuen Version entsteht keine weitere Sicherung |

Korrektur zu U2, ohne Änderung am Schema:

```diff
--- a/core/backup.ts
+++ b/core/backup.ts
@@ const manifestFile = 'manifest.json'
+/** Waits as long as core/history.ts for another connection to finish. */
+const timeout = 1000
@@ export function saveProfile
-    const db = new DatabaseSync(file, { readOnly: true })
+    const db = new DatabaseSync(file, { readOnly: true, timeout })
@@ export async function backupBeforeUpgrade
-  const db = new DatabaseSync(file)
+  const db = new DatabaseSync(file, { timeout })
```

Der zugehörige Test sperrt das Profil 400 ms lang. Er schlägt ohne die Korrektur fehl und kommt deshalb erst mit ihr in `upgrade-faults.mjs`.

## Gemeinsame Änderungen

- Schema, IPC, Abhängigkeiten, Anwendungscode: keine.
- `docs/beta/BETA.md`: Abschnitt zum Versionswechsel um Beta 7 und den neuen Test ergänzt.
- Vorschlag für `package.json`: `"test:upgrade": "npm run build && node tests/upgrade-faults.mjs"`. Nicht eingetragen, weil die Datei gemeinsam genutzt wird.

## Sicherheit

Rechte, die eine ältere Version nicht kannte, stehen nach dem Upgrade auf „verboten“. Unterbrochene Aufträge und Zustellungen werden angehalten und nicht erneut gesendet. Keine neuen Kanäle oder Rechte.

## Tests

Windows 11 x64, Node 26, nur temporäre Profile, keine Modellaufrufe. Die Installer von Beta 6 und Beta 7 haben danach dieselbe Prüfsumme.

| Befehl | Ergebnis |
|---|---|
| `node tests/beta-upgrade.mjs <alt> <neu> <Version>` | 16 von 16 Läufen bestanden |
| `node tests/upgrade-faults.mjs <neu>` | dreimal bestanden |
| Gegenprobe des Vergleichs | zehn von zehn künstlichen Verlusten erkannt, unverändertes Profil ohne Meldung |
| `npm run build` | bestanden |
| `npm test` | dreimal 529 von 529, zweimal nicht: einmal drei Fehler, einmal einer |

Die Fehler in `npm test` betreffen vorhandene Tests und sind nicht behoben. Im Lauf mit einem Fehler überschritt `tests/worktrees.test.ts` („entfernt nur eigene saubere Worktrees …“) fünf Sekunden. Im Lauf mit drei Fehlern war `tests/processes.test.ts` beteiligt, die übrigen Namen sind nicht festgehalten. Der Rechner war durch andere Arbeiten belastet. Dass dies die Ursache ist, ist nicht nachgewiesen.

## Offen

- U2 nach Zustimmung übernehmen, danach das Paket neu bauen und die Matrix stichprobenartig wiederholen.
- macOS und das Upgrade mit dem Installationsassistenten prüfen.
- Die Versionsnummer ist seit Beta 7 unverändert. Dadurch tragen auf `main` acht Datenstände (Schema 0 bis 4 und 6 bis 8) dieselbe Nummer, und die Testliste der Beta beginnt nach dem Upgrade nicht neu. Vor der Weitergabe erhöhen, siehe V3 in den [offenen Punkten](../reviews/BETA8-OFFENE-PUNKTE.md).
- Nach jeder neuen Schemanummer den letzten Stand von `main` als Ausgangsversion ergänzen.

## Übergaben

- **Claude NEXUS 1:** über U2 entscheiden, U3 und `test:upgrade` bei der Integration übernehmen. M08 (`claude/m08e-abschlussmessung`) ist noch nicht in `main` und in dieser Matrix nicht enthalten. Es ändert das Schema nicht.
- **N02:** In GitHub Actions ein älteres Paket installieren, ein Profil anlegen und das neue darüber installieren.
