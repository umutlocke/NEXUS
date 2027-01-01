# BETA-UPGRADE · Upgrade, Datenmigration und Datenverlust

Agent: Claude NEXUS 2
Branch: `claude/beta-upgrade-abnahme` · Ausgangspunkt: `main` 6ef8df2, inzwischen mit `main` 74a51f6 zusammengeführt (Schema 8)
Vorschlag für den Status: teilweise. Unter Windows bestehen alle 15 Upgrade-Pfade ohne Datenverlust, U2 und U3 sind behoben. macOS und das Upgrade mit dem Installationsassistenten stehen aus. Betrifft [A05, M03 und N02](../ki-agenten/FREEBUFF.md)
Bereit zur Integration: ja, Stand f5f4f23. Spätere Commits ändern nur Tests und Dokumente
Entschieden am 01.01.2027: Die nächste Version heißt [0.9.0-beta.8](#empfehlung-zur-versionsvergabe). Die Integration setzt die Nummer

## Änderungen für den Nutzer

Text für das Changelog:

- NEXUS startet auch dann, wenn ein anderes Programm das Profil kurz sperrt. Es versucht es höchstens dreimal und bricht danach ab.
- Lässt sich das Profil nicht öffnen, nennt die Meldung den Grund auf Deutsch: gesperrt, schreibgeschützt, beschädigt, keine NEXUS-Datenbank, neuere Version oder kein Speicherplatz.
- NEXUS öffnet keine fremden oder beschädigten Datenbanken mehr. Bisher fiel das nicht auf, wenn die Datei schon die aktuelle Schemanummer trug, und NEXUS schrieb hinein.
- Die automatische Sicherung vor einer Umstellung wird nur noch als Ganzes ersetzt.

Profile aus 0.8.2, Beta 1 bis Beta 7 und allen späteren Zwischenständen öffnen sich vollständig. Auch ein Absturz während der Umstellung kostet keine Daten.

## Upgrade-Matrix

Zielstand ist das unter Windows x64 gebaute Programm zu f5f4f23, also mit den Korrekturen U2 und U3. Es nennt sich noch 0.9.0-beta.7, verwendet aber Schema 8. Beta 6 und Beta 7 stammen aus den vorhandenen Installern, die nur entpackt wurden. Die übrigen Programme sind aus dem genannten Commit gebaut.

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
| Gegenprobe, `main` vor den Korrekturen | 6ef8df2 | 8 | bestanden | bestanden, ohne unnötige Sicherung | bestanden | bestanden | entfällt |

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
| Prozess endet vor jedem der 57 Schritte von Prüfung, Sicherung und Umstellung | bestanden. Das Profil ist immer vollständig alt oder vollständig neu. In 29 Fällen standen schon geänderte Seiten in der Datei, SQLite nahm sie zurück |
| Dasselbe mit einer vorhandenen früheren Sicherung, 58 Schritte | bestanden. In jedem Augenblick liegt mindestens eine vollständige Sicherung vor |
| Gebautes Programm hart beendet, neun Zeitpunkte während Sicherung und Umstellung, Profil mit 60.000 Aufträgen | bestanden, auch der Neustart |
| Kein Platz für die neuen Tabellen (Größenlimit der Datenbank) | bestanden, Datei bytegleich |
| Datenbank dauerhaft gesperrt: exklusiv, schreibend, lesend | bestanden. Abbruch nach drei Versuchen, Datei bytegleich, nach Freigabe normales Upgrade |
| Datenbank kurz exklusiv gesperrt, 0,4 Sekunden im Kern und 2,5 Sekunden am Programm | bestanden, vorher fehlgeschlagen (U2) |
| Profil aus einer neueren Version | bestanden, abgewiesen und bytegleich |
| Keine Datenbank, fremde Datenbank, schreibgeschützte Datei | bestanden, abgewiesen und bytegleich |
| Beschädigte Seiten, vor und nach der Umstellung | bestanden, abgewiesen und bytegleich |

Alle Meldungen sind am gebauten Programm aus dem Fenster gelesen und enthalten keinen englischen SQLite-Text.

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
| 01.01.2027 | c · Übergabe | Matrix und offene Punkte dokumentiert | 84aa776 |
| 01.01.2027 | d · U2 und U3 | Begrenzte Wiederholung, Prüfung vor dem Öffnen, deutsche Meldungen, 20 neue Tests (später 24) | 67d1224 |
| 01.01.2027 | e · Wiederholung der Matrix | Ein Fehler im Upgrade-Test gefunden und behoben (U5), `main` übernommen, alles erneut geprüft | 1927ee7, f5f4f23 |
| 01.01.2027 | f · Versionsvergabe und J11 | Empfehlung und Vorschlag geschrieben, Beta 8 vom Nutzer bestätigt | 728e667 |

## Entscheidungen

| Anlass | Wahl | Begründung | Verworfen |
|---|---|---|---|
| Für 0.8.2 bis Beta 5 liegt kein Paket vor | Aus den Commits bauen | Die Sperrdatei ist bis auf die Versionsnummer gleich, also entstehen dieselben Abhängigkeiten | Herunterladen, die Artefakte auf GitHub gelten sieben Tage |
| Aufträge und Chats brauchen ein Modell | Zeilen im alten Format schreiben und mit der alten App gegenlesen | Kein Modellaufruf, trotzdem von der alten Version bestätigt | Anbieter in gepackten Programmen nachbilden |
| Woran erkennt man Datenverlust? | Jede Zeile vergleichen | Zählen übersieht gekürzte Texte und geänderte Rechte | Nur Stichproben über die Oberfläche |
| Wann den Prozess beenden? | Vor jedem einzelnen Schritt, dazu am echten Programm | Zufällige Zeitpunkte treffen die kritischen Stellen nicht zuverlässig | Nur zeitgesteuerte Abbrüche |
| Wie lange auf eine Sperre warten? | Drei Versuche, jeder wartet je Zugriff bis zu einer Sekunde, dazwischen 250 und 750 ms Pause | Virenscanner und Sicherungsprogramme geben die Datei meist schnell frei. Der Nutzer wartet nicht unbegrenzt auf ein Fenster | Unbegrenzt warten, nur einmal länger warten |
| Was wird wiederholt? | Nur Sperren: `SQLITE_BUSY`, `SQLITE_LOCKED`, `EBUSY`, `EPERM`, `EACCES` | Unter Windows melden geöffnete Dateien auch `EPERM`. Beschädigungen werden durch Warten nicht besser | Jeden Fehler wiederholen |
| Woran erkennt man ein NEXUS-Profil? | An Tabellen und Spalten, die es seit der ersten Version gibt | Auch andere Programme haben Tabellen namens `runs` oder die Schemanummer 8 | Nur Tabellennamen, eine neue Kennung in der Datei (wäre eine Schemaänderung) |
| Beschädigung beim Start erkennen | `PRAGMA quick_check` vor jedem Öffnen | Ohne sie öffnete NEXUS ein beschädigtes Profil im aktuellen Schema und schrieb hinein. Kosten: 7 ms bei 6 MiB, 139 ms bei 122 MiB, 669 ms bei 611 MiB | `integrity_check` bei jedem Start, langsamer |
| Ort der Logik | `core/profile.ts` und `core/sqlite.ts` | `core/main.ts` ändern fast alle offenen Branches, dort bleibt nur der Aufruf | Alles in `core/main.ts` |

## Fehlgeschlagene Wege

- Der erste Entwurf der Meldung versprach, die Datenbank sei „nicht verändert“. Das gilt nicht, wenn erst nach einer fertigen Umstellung etwas scheitert. Sie sagt jetzt, dass nichts gelöscht oder ersetzt wurde.
- Ein kleines Profil stellt sich zu schnell um, um es am echten Programm zu unterbrechen. Erst 60.000 Aufträge ließen genug Zeit.
- Ein Testlauf wartete endlos, weil `taskkill` das Testprogramm einmal nicht beendet hatte. Der Test beendet den Prozess jetzt zusätzlich direkt.

## Fehler und Lösungen

| Kennung | Symptom | Ursache | Stand |
|---|---|---|---|
| U1 | `beta-upgrade.mjs` schlägt gegen `main` fehl | Der Test verlangte exakt gleiche Objekte. Inzwischen gibt es zusätzliche Rechte und ein Feld je Chatraum, außerdem öffnet NEXUS die letzte Ansicht wieder | behoben. Der Test verlangt jeden alten Wert und prüft neue Rechte gesondert |
| U2 | NEXUS startete nicht, wenn eine andere Verbindung das Profil beim Upgrade kurz exklusiv sperrte | `backupBeforeUpgrade` brach nach 29 ms ab, `core/history.ts` wartet eine Sekunde. Dieselbe Lücke gab es beim Sichern und beim Prüfen einer Sicherung. Eine nur gesperrte Sicherung galt sogar als „beschädigt“ | behoben. Tests: `tests/profile.test.ts`, `tests/upgrade-faults.mjs` |
| U3 | Englischer oder unzutreffender Text bei gesperrter oder ungültiger Datei | `core/main.ts` gab Meldungen von SQLite unverändert weiter und riet immer zu Speicherplatz und Schreibrechten | behoben, `core/sqlite.ts` erklärt jeden Fall |
| U3a | Eine fremde Datenbank mit Schemanummer 8 und ein beschädigtes Profil im aktuellen Schema wurden geöffnet und beschrieben | Geprüft wurde nur vor einer Umstellung | behoben, Prüfung vor jedem Öffnen |
| U3b | War eine frühere Sicherung in einem anderen Programm geöffnet, löschte NEXUS unter Windows deren `manifest.json` und brach dann ab | Die alte Sicherung wurde Datei für Datei gelöscht | behoben, sie wird als Ganzes umbenannt und erst nach dem Ersetzen gelöscht |
| U4 | Versionen bis Beta 7 öffnen ein neueres Profil ohne Warnung | Die Prüfung der Schemanummer kam erst mit M03 | nicht nachträglich lösbar. Im Test ging nichts verloren. Nachtrag: Wurde eine Rolle in der neuen Version gespeichert, zeigt die alte keine Übersicht mehr, siehe [K09C](K09C-UPGRADE.md#phase-b--rückwärtskompatibilität). Nach der Rückkehr zur neuen Version entsteht keine weitere Sicherung |
| U5 | In der ersten Wiederholung der Matrix schlugen zwei von 16 Läufen fehl (Schema 4 und 6) | Fehler im Test. Er verglich die Sicherung mit einem Stand vor dem letzten Start der alten Version. Dieser Start leert deren Liste beendeter Programme | behoben, verglichen wird jetzt mit dem Stand direkt vor dem Upgrade |
| U6 | Seit K09 (`main` 0e5f1da) können ältere Stände Karten mit Ausfallprofil nicht lesen. Die Schemanummer 8 warnt davor nicht | `routing` lehnt unbekannte Felder ab, `fallback` kam ohne neue Schemanummer hinzu | dokumentiert, siehe [Rückweg](#rückweg-auf-eine-ältere-version). Gemeldet von Claude NEXUS 1, hier nachgemessen |

### Rückweg auf eine ältere Version

Gemessen am Lesepfad der Karten (`core/tasks.ts`) mit einer Testdatenbank, nicht am gebauten Programm:

| Karte aus `main` 0e5f1da | Beta 7 (9a802fb) | Schema 8 vor K09 (728e667) |
|---|---|---|
| ohne Ausfallprofil | lesbar | lesbar |
| mit Ausfallprofil | NEXUS startet nicht | NEXUS startet und zeigt das Board. Die Karte und die vollständige Aufgabenliste lassen sich nicht laden |
| mit Ausfallprofil, Auftrag lief beim Beenden noch | NEXUS startet nicht | NEXUS startet nicht |

In allen Fällen blieb die Karte mit Ausfallprofil unverändert. Mit der neueren Version ist sie wieder lesbar. Umgekehrt liest `main` 0e5f1da ältere Karten ohne Einschränkung.

Für Beta 8 ist keine eigene Schemanummer für K09 nötig: Kein weitergegebenes Paket hat Schema 8 ohne K09. Beta 7 prüft die Nummer ohnehin nicht.

## Gemeinsame Änderungen

- Schema, Migration, IPC, Abhängigkeiten: keine.
- `core/backup.ts`: Wartezeit, deutsche Meldungen, Erkennung fremder Datenbanken, Austausch der automatischen Sicherung. Das Format der Sicherung ist unverändert. Mit Claude NEXUS 1 abgestimmt. Die Auflagen sind erfüllt und getestet: Bei fehlendem Zugriff nennt die Meldung die Rechte. Eine beiseitegelegte Sicherung `vor-schema-8.alt` bleibt erhalten, bis die neue geprüft ist. Die Erkennung verlangt nur einen Mindestbestand an Spalten, zusätzliche Tabellen und Spalten sind erlaubt.
- `core/main.ts`: nur der Block zum Öffnen des Profils und ein Import.
- Neu: `core/profile.ts` (Prüfung, Wiederholung, Text der Meldung) und `core/sqlite.ts` (Fehler erklären, NEXUS-Datenbank erkennen).
- Probezusammenführung mit zwölf offenen Branches (M08e, Zeitlimits lokaler Modelle, K06 bis K09, K11, J11 bis J15): Dieser Branch bringt keinen Konflikt hinzu, der nicht schon gegenüber `main` besteht.
- `docs/beta/BETA.md`: Abschnitt zum Versionswechsel um Beta 7 und den neuen Test ergänzt.
- Vorschlag für `package.json`: `"test:upgrade": "npm run build && node tests/upgrade-faults.mjs"`. Nicht eingetragen, weil die Datei gemeinsam genutzt wird.

## Sicherheit

Rechte, die eine ältere Version nicht kannte, stehen nach dem Upgrade auf „verboten“. Unterbrochene Aufträge und Zustellungen werden angehalten und nicht erneut gesendet. Keine neuen Kanäle oder Rechte.

Text für SECURITY.md: NEXUS prüft vor jedem Öffnen, ob die Datenbank zu NEXUS gehört, ihre Schemanummer bekannt ist und ihre Seiten unbeschädigt sind. Schlägt die Prüfung fehl, startet NEXUS nicht. Es löscht, ersetzt oder repariert dabei nichts. Eine leere Datei neben früheren Sicherungen gilt als Schaden und nicht als neues Profil.

## Tests

Windows 11 x64, Node 26, nur temporäre Profile, keine Modellaufrufe. Die Installer von Beta 6 und Beta 7 haben danach dieselbe Prüfsumme.

| Befehl | Ergebnis |
|---|---|
| `node tests/beta-upgrade.mjs <alt> <neu> <Version>` | 16 von 16 Läufen bestanden auf f5f4f23. Zuvor auf 67d1224 zuerst 14 von 16 (U5, Fehler im Test), nach der Testkorrektur 16 von 16 |
| `node tests/upgrade-faults.mjs <neu>` | bestanden auf 67d1224 und f5f4f23 |
| Probe mit einem Testpaket namens 0.9.0-beta.8 | Upgrade von 0.8.2, Beta 6, Beta 7 und 6ef8df2 bestanden. Gebaut aus 67d1224, nicht weitergegeben |
| `npm run build` | bestanden |
| `npm test` | 553 von 553 auf f5f4f23, mit den vier zusätzlichen Tests 557 von 557 |

`tests/profile.test.ts` läuft in `npm test` mit und enthält 24 Tests: kurze, längere und bleibende Sperre, Zahl der Versuche, zehn Arten nicht zu öffnender Dateien mit Bytevergleich, erster Start, gesperrte und beiseitegelegte Sicherung, erlaubter Mehrbestand und Texte. Einer davon schlägt fehl, sobald ein neues Schema eine Spalte entfernt, auf die sich die Erkennung stützt.

Vor der Übernahme von `main` überschritt `tests/clone.test.ts` („J07: bindet die Push-Bestätigung an HEAD“) in einem von zwei Gesamtläufen fünf Sekunden. Einzeln bestand die Datei dreimal. Pull Request 10 hat diese Tests inzwischen überarbeitet. Danach überschritt „J07: pusht einen neuen Branch mit Upstream …“ in einem von drei Gesamtläufen dasselbe Limit mit 5151 ms. Einzeln bestand die Datei wieder dreimal. Die Git-Tests liegen unter Last also weiter nahe am Limit.

## Empfehlung zur Versionsvergabe

**Die nächste Nummer ist 0.9.0-beta.8. Vergeben wird sie bei der Integration, unmittelbar bevor Pakete weitergegeben werden.** Das hat der Nutzer am 01.01.2027 so entschieden. Die Regeln weiter unten bleiben eine Empfehlung. Die zentrale Versionsnummer ist hier nicht geändert.

### Befund

Seit dem Beta-7-Paket (9a802fb) steht `package.json` unverändert auf 0.9.0-beta.7. Auf `main` tragen dadurch acht Datenstände dieselbe Nummer: Schema 0 bis 4 und 6 bis 8. Auf Branches kommt Schema 5 mit verschiedenen Tabellen hinzu.

| Folge | Auswirkung |
|---|---|
| Zwei Programme mit derselben Nummer verhalten sich verschieden | Das ausgelieferte Beta 7 öffnet jedes neuere Profil ohne Warnung. Ein späterer Stand, der sich ebenfalls Beta 7 nennt, lehnt es ab |
| Fehlerberichte sind nicht zuzuordnen | Der Beta-Bericht nennt nur die Nummer, kein Schema und keinen Commit |
| Zwei Berichte wirken vergleichbar | Der Vergleich warnt nur bei verschiedenen Nummern |
| Die Testliste beginnt nicht neu | Sie wird je Versionsnummer gespeichert |
| Die Angabe `app` in einer Sicherung ist mehrdeutig | Das Feld `schema` im selben Manifest ist eindeutig, die Wiederherstellung funktioniert also |

### Regeln

1. **Eine Nummer, ein Schema.** Wer `schema` auf `main` erhöht, erhöht im selben Commit auch die Versionsnummer in `package.json` und `package-lock.json`. Das macht nur die Integration. Ab Beta 8 gilt das auch für neue Felder in gespeicherten Daten, wenn die zuletzt weitergegebene Version sie ablehnt. Ein optionales Feld genügt dafür, siehe U6.
2. **Jedes weitergegebene Paket bekommt eine eigene Nummer.** Eine Nummer wird nie für einen zweiten Stand verwendet, auch nicht nach einem zurückgezogenen Paket.
3. **Aufgabenbranches ändern die Nummer nicht.** Sonst entsteht bei jeder Integration ein Konflikt. Ihre Programme laufen ohnehin nur mit Testprofilen.
4. **Nur die Form `0.9.0-beta.N` verwenden.** Ein Zusatz wie `.dev.1` erscheint im Beta-Bericht als „unbekannt“, weil `shared/beta.ts` ihn nicht kennt. `beta.8-dev` gilt nach den SemVer-Regeln sogar als neuer als `beta.10`.

Übersprungene Nummern sind unproblematisch. Die bisherigen Stände nachträglich umzubenennen lohnt sich nicht, für sie gelten Commit und Schemanummer.

### Ablauf für Beta 8

1. Die für Beta 8 vorgesehenen Branches integrieren und die Schemanummer festlegen.
2. Nummer in beiden Dateien setzen: `npm version 0.9.0-beta.8 --no-git-tag-version`.
3. Den Stand als Ausgangsversion in `tests/beta-upgrade.mjs` ergänzen, sobald es einen Nachfolger gibt.
4. Upgrade-Matrix mit dem neuen Paket wiederholen, mindestens 0.8.2, Beta 6, Beta 7 und den letzten Stand von `main`.
5. Paketlauf für alle drei Systeme abwarten, erst danach in `docs/beta/BETA.md` verlinken.
6. Testern mitteilen: Nach dem Wechsel auf Beta 8 das Profil nicht mehr mit Beta 7 oder älter öffnen. Diese Versionen warnen nicht.

### Vorschläge zur Absicherung

Nicht umgesetzt, weil sie gemeinsame Dateien betreffen:

- Ein Test, der zu jeder Versionsnummer genau eine Schemanummer festhält und fehlschlägt, wenn nur eine der beiden steigt.
- Schemanummer im Beta-Bericht (`shared/beta.ts`) anzeigen.

## Abstimmung mit J11 · `exchange-state.json`

Freebuff 2 hat festgestellt, dass die Profilsicherung `exchange-state.json` nicht enthält. Das trifft zu: `core/backup.ts` sichert nur `nexus.sqlite`. Nach einer Wiederherstellung fehlten importierte Skill-Versionen und die Herkunft importierter Notizen. Auf `main` gibt es die Datei noch nicht, deshalb entsteht dort heute kein Verlust.

**Aufteilung:** Dieser Branch ändert in `core/backup.ts` nur Wartezeiten, Meldungen, die Erkennung fremder Datenbanken und den Austausch der automatischen Sicherung. Das Format bleibt bei 1. Die zusätzliche Datei kommt mit der Integration von J11 auf diesen Stand. Claude NEXUS 1 ist einverstanden und hält es in KOORDINATION.md fest.

**Vorschlag für die Ergänzung:**

| Punkt | Vorschlag |
|---|---|
| Manifest | Format 2 mit einer Liste `files` aus Name, Größe und SHA-256. Format 1 bleibt lesbar. Ältere Versionen lehnen Format 2 ab, statt die Datei still wegzulassen |
| Erlaubte Namen | feste Liste, zuerst nur `exchange-state.json`. Nie Namen aus dem Manifest als Pfad verwenden |
| Fehlende Datei | erlaubt, weil sie erst beim ersten Austausch entsteht |
| Sichern | für beide Wege: `saveProfile` und damit auch die automatische Sicherung vor einer Umstellung |
| Wiederherstellen | vor dem Schreiben mit dem Schema aus `core/exchange-state.ts` prüfen |
| Später | Skill-Dateien, Verlauf und `skill-state.json` (K10, K11) über dieselbe Liste |

Offene Frage an Freebuff 2: Die Datei enthält eine Kennung der Installation. Wird eine Sicherung auf einem zweiten Rechner eingespielt, hätten beide dieselbe Kennung. Soll sie dabei neu vergeben werden?

## Offen

- macOS und das Upgrade mit dem Installationsassistenten prüfen.
- Versionsnummer bei der Integration auf 0.9.0-beta.8 setzen, siehe [Ablauf](#ablauf-für-beta-8), [Empfehlung](#empfehlung-zur-versionsvergabe) und V3 in den [offenen Punkten](../reviews/BETA8-OFFENE-PUNKTE.md).
- Fehlt `nexus.sqlite` ganz, legt NEXUS wie bisher ein neues Profil an, auch wenn daneben automatische Sicherungen liegen. Ob es dann warnen soll, ist eine Entscheidung zur Bedienung.
- Eine Sperre während des Betriebs ist unverändert: `core/history.ts` wartet eine Sekunde.
- Upgrade-Matrix auf dem Stand mit K06 bis K09 wiederholen, dabei eine Karte mit Ausfallprofil aufnehmen. Die bisherigen Läufe enthalten K09 nicht.
- Hinweis zu K09, nicht Teil dieses Branches: Endet NEXUS während eines Ersatzlaufs unerwartet, entfernt der nächste Start `checkpoint.outage` (`core/tasks.ts`, Konstruktor). Nach dem Code beginnt das Fortsetzen dann wieder mit dem ausgefallenen Profil. Beim Notstopp bleibt der Ersatz dagegen vorgesehen.
- Nach jeder neuen Schemanummer den letzten Stand von `main` als Ausgangsversion ergänzen.

## Übergaben

- **Claude NEXUS 1:** Etappe 5 kann beginnen. Bitte die Nummer 0.9.0-beta.8 nach dem [Ablauf für Beta 8](#ablauf-für-beta-8) setzen und `test:upgrade` bei der Integration eintragen. M08 (`claude/m08e-abschlussmessung`) ist noch nicht in `main` und in dieser Matrix nicht enthalten.
- **Freebuff 2 (J11, K10, K11):** `core/backup.ts` erst auf diesem Stand erweitern, siehe [Abstimmung](#abstimmung-mit-j11--exchange-statejson).
- **J12:** Mit der nächsten Schemanummer die Matrix wiederholen.
- **N02:** In GitHub Actions ein älteres Paket installieren, ein Profil anlegen und das neue darüber installieren.
