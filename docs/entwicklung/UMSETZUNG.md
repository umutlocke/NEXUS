# Umsetzungsprotokoll

## Privates NEXUS-Chatarchiv

Basis a2669ba. Lokaler Chatimport und Aufgabenverknüpfungen auf codex/obsidian-chats. Build und 370 Tests bestanden. Windows-Aufgabe und Wiki-Verweise geprüft. Freebuff benötigt einen bereitgestellten Export. Bei Änderungen der lokalen Sitzungsformate den Parser erneut prüfen. Keine Gesprächsinhalte im Repository.

## Obsidian · Automatischer GitHub-Abgleich

Ab 0f908d6 liest vault-sync.mjs die GitHub-Branches über einen separaten lokalen Git-Speicher. Geänderte Branchspitzen erhalten Dokumentation, Chronik und Links im Vault. GitHub-Status.md zeigt den Überblick. Build und 368 Tests bestanden. Windows-Aufgabe bei Anmeldung und alle 15 Minuten erfolgreich getestet. Keine Übertragung lokaler Notizen. Für weitere Rechner den Abgleich separat einrichten.

## Obsidian · Lokale Projektnotizen

Basis bf5146a. Separater Branch codex/obsidian mit lokalem Export der Dokumentation und verknüpfter Git-Chronik. Einzelne geprüfte Notizausschnitte für lokale Direktaufträge. Build, 367 Tests und tests/vault-ui.mjs bestanden. Keine echten Modellaufrufe. Anleitung in README.md. Vor Integration mit parallel bearbeiteten Dateien abgleichen. Die geräteübergreifende Synchronisierung bleibt offen.

## J06 · Git-Tests unter Windows beschleunigen

**Ursache:** Kein Hänger, keine Sperre und kein Netzwerk. Jeder Abgleichtest startete 29 bis 64 Git-Prozesse nacheinander, unter Windows je etwa 40 ms. Auf den langsameren Rechnern von GitHub reichten fünf Sekunden nicht. `EPERM` beim Aufräumen war eine Folge: Nach dem Abbruch lief noch ein Git-Prozess im Testordner.

**Änderung in tests/clone.test.ts und tests/git.test.ts:**

- Repositories entstehen einmal je Testlauf und werden je Test kopiert.
- Commit, Branch, Ablage und Änderungen liest beim Abgleich ein Aufruf statt vier.
- Fünf Tests mit mehreren unabhängigen Fällen sind in zwölf getrennt. Alle Prüfungen bleiben erhalten.

**Zeitlimits:** Die pauschalen 20 Sekunden aus M06 sind in allen drei Git-Testdateien entfernt. Kein einzelner Test brauchte ein höheres Limit. Gemessen wurde der vollständige Testlauf samt den Sicherheitsprüfungen aus M06 mit begrenzten Prozessorkernen, ähnlich einem GitHub-Rechner:

| Längster Test | Stand M06 | Jetzt, 4 Kerne (3 Läufe) | Jetzt, 2 Kerne |
|---|---|---|---|
| tests/clone.test.ts | 4,5 bis 5,0 s | 3,0 bis 3,1 s | 3,3 s |
| tests/git.test.ts | 3,8 bis 4,0 s | 2,7 bis 2,8 s | 3,0 s |
| tests/hostile-git.test.ts | 1,5 s | 1,5 s | 1,7 s |

Bei plötzlicher Überlast mit 56 Rechenprozessen auf 28 Kernen brachen im ersten von fünf Läufen 32 von 70 Tests ab, die vier folgenden bestanden. Dabei brauchten auch einzelne Tests bis zu 31 Sekunden, ein höheres Limit hätte das nicht zuverlässig verhindert. Diese Messung lief vor der Kürzung von tests/git.test.ts.

Gegenprobe: Ohne `--ff-only` schlagen zwei Tests fehl, ohne `--no-overwrite-ignore` einer.

**Gesamtprüfung nach der Zusammenführung mit M06 und D1b unter Windows:** Build, 366 Tests in 46 Dateien in fünf vollständigen Läufen, zwölf RAM-Prüfungen und Lasttest. Dazu hostile-ui, emergency-ui, project-ui, smoke, letters-ui, chat-ui, board-ui, memory-ui, results-ui, capabilities-ui, usage-ui, profiles-ui, graph-ui, dashboard-ui, manual-ui, beta-ui, collab-ui und secrets-ui. Keine Modellaufrufe. Das gepackte Programm wurde nicht geprüft.

**GitHub Actions steht für diesen Stand aus** (Windows, macOS Intel und macOS Apple Silicon). a6beff3 ändert keine Datei, die den Workflow auslöst, er muss von Hand gestartet werden. Lauf 21 auf dem Stand davor (4828aea) war unter Windows vollständig grün, dort noch mit 20 Sekunden. Auf macOS Intel scheiterte nur der Nachkommen-Test, den diese Änderung behebt. Für Apple Silicon stellte GitHub keinen Rechner bereit.

## M05 · Übrig gebliebene Prozesse auf macOS erkennen

**Ursache:** `ps` nennt Startzeiten nur in abgeschnittenen ganzen Sekunden. NEXUS verglich sie auf die Millisekunde mit dem gespeicherten Beginn des Elternprozesses. Ein Nachkomme aus derselben Sekunde wirkte dadurch älter und wurde verworfen. Der Eintrag wurde danach gelöscht, sodass auch ein zweiter Versuch nichts fand. Der Test schlug nur fehl, wenn beide Starts in dieselbe Sekunde fielen.

**Änderung:** Außerhalb von Windows gilt für den Beginn dieselbe Toleranz von zwei Sekunden wie bei der direkten Erkennung. Die übrigen Bedingungen sind unverändert: gleiche Prozessgruppe und Start vor dem letzten Lebenszeichen. Windows liefert Millisekunden und behält die genaue Grenze.

**Schutz fremder Prozesse:** Eine Prozess-ID wird nicht neu vergeben, solange eine Gruppe sie trägt. Jeder verwaltete Prozess eröffnet eine eigene Sitzung, der Außenstehende nicht beitreten können. Terminals haben eigene Sitzungen und stehen nicht im Prozessverzeichnis.

| Nachstellung unter Linux (WSL) mit echter `ps`-Ausgabe | Vorher | Jetzt |
|---|---|---|
| Erkannte Nachkommen nach 30 Abstürzen | 0 | 30 |
| Erkannte Nachkommen nach 60 weiteren Abstürzen | nicht gemessen | 60 |
| Fälschlich erkannte Prozesse in beiden Durchgängen, 10.716 Einträge | nicht gemessen | 0 |

Im zweiten Durchgang liefen je Absturz sieben fremde Prozesse oder Prozessgruppen daneben, darunter ein Terminal mit eigenen Kindern, gestartet unmittelbar vor und nach dem verwalteten Prozess. Der Versuch, einer verwalteten Gruppe von außen beizutreten, scheiterte in allen 60 Fällen am System. Alle drei Stellen, die Prozesse registrieren, eröffnen außerhalb von Windows eine eigene Sitzung.

**Oberflächentest:** emergency-ui wartete beim ersten Auftrag auf die echte Rückfrage und blieb ohne Klick hängen, auch auf dem Stand vor dieser Änderung. Er beantwortet sie jetzt selbst und prüft, dass sie erscheint. Frühere Erfolge können von einer Bestätigung von Hand abhängen.

Der Absturztest beginnt jetzt am Anfang einer Sekunde und trifft den Fehlerfall damit zuverlässig. **Auf macOS nicht geprüft.** Lauf 20 ohne diese Änderung zeigt den Fehler auf macOS arm64 und x64, dort als einzigen fehlgeschlagenen Test. Unter Linux lief nur die Erkennung mit echten Prozessdaten, nicht die App.

## D1b · Lange Chats ohne Verzögerung

Die Nachrichtenliste liegt jetzt in `ui/letters.tsx`. Sie hält höchstens 121 Nachrichten, lädt in beide Richtungen nach und stellt die Position selbst wieder her. Tippen zeichnet sie nicht neu. Die Auftragsliste der Seitenleiste ist ebenfalls eine eigene Komponente, weil sie bei jeder Chatnachricht vollständig neu gezeichnet wurde.

Unter Windows bestanden auf Basis von M06 Build, 358 Tests in 46 Dateien, letters-ui, chat-ui, manual-ui, results-ui und hostile-ui. Zwölf RAM-Prüfungen und zwölf weitere Oberflächentests bestanden zuvor auf Basis von M05. Vorher und nachher sind mit denselben Profilen gemessen, siehe [Bericht](../reviews/M08-STABILITAET.md#lange-chats-nach-der-optimierung). Keine Modellaufrufe.

Nicht geprüft sind macOS und das gepackte Programm. Offen für M08 bleiben außerdem ein mehrstündiger Lauf und D3 bis D5.

## M06 · Manipulierte Inhalte

Zuerst entstanden die Angriffe als Tests, dann die Korrekturen. Gegen den Stand vor M06 schlugen sie wie folgt fehl:

| Fund | Folge vorher | Jetzt |
|---|---|---|
| Filter in `.git/config` | Fremdes Programm lief beim Anzeigen von Status und Diff | Beim Lesen abgeschaltet, Schreiben gesperrt |
| `uploadpack` und `sshCommand` in `.git/config` | Fremdes Programm lief beim Abrufen | Abrufen gesperrt |
| `git.exe` im Projektordner | Windows fand sie vor dem installierten Git | Git nur aus absoluten Ordnern des Suchpfads |
| `core.worktree` | Dateien außerhalb des Projekts erschienen im Status | Arbeitsordner ist fest der Projektordner |
| Ordnerverknüpfung im Projekt | Diff zeigte Dateien dahinter | Diff, Vormerken, Branchwechsel und Fast-forward sperren sie |
| Langer Text aus `sk-`-Teilen | Schlüsselsuche blockierte die App bis zu 42 Sekunden | Unter einer Sekunde |
| Unsichtbare Zeichen in Importen | Versteckte Anweisungen, täuschende Namen in Freigaben | Abgewiesen |
| Auslöser in einer fremden Sicherung | Hätten nach dem Zurückspielen Rechte ändern können | Sicherung wird abgewiesen |
| Antwort eines lokalen Dienstes | Unbegrenzt gelesen | Modellliste und Modellangaben höchstens 5 MiB |

Zusätzlich gesperrt sind Git-Daten außerhalb des Projekts (`commondir`) und bedingte Einbindungen in der Git-Konfiguration. Änderungen innerhalb von Submodulen zeigt der Status nicht mehr an, da Git dafür deren Konfiguration ausführen würde.

Schon vorher wirksam waren die Prüfung von IDs, Pfaden, Versionen und Zusatzfeldern an der Desktopbrücke, die Schemas für Importe und Teamdaten sowie die Anzeige als reiner Text. Der Test `hostile-ui` belegt das im echten Fenster mit HTML, Skripten, Links und eingebetteten Anweisungen in Chats, Aufgaben, Wissen, Profilen und Modellantworten. Er besucht 17 Ansichten und versucht 18 unzulässige Aufrufe. Kein Skript lief, nichts verließ die App, kein weiterer Modellaufruf startete und keine Freigabe entstand.

Unter Windows bestanden Build, 357 Tests in 46 Dateien, zwölf RAM-Prüfungen, der Lasttest sowie hostile-ui, emergency-ui, smoke, memory-ui, board-ui, chat-ui, results-ui, capabilities-ui, usage-ui, profiles-ui, graph-ui, dashboard-ui, manual-ui, project-ui, beta-ui, collab-ui und secrets-ui. Keine Modellaufrufe. Ein erster Gesamtlauf brach beim Fast-forward-Test nach 5 Sekunden ab. Die Prüfung der Git-Konfiguration kostet je Aktion einen weiteren Git-Aufruf. Die Git-Tests haben jetzt 20 Sekunden Zeit, zwei weitere vollständige Läufe bestanden. Nach der Zusammenführung mit dem Löschtest aus M04b bestanden Build, 358 Tests, hostile-ui und smoke erneut.

Grenzen: macOS, das gepackte Programm und Netzabrufe von echten Servern sind nicht geprüft. Ob ein Modell eingebetteten Anweisungen inhaltlich folgt, kann NEXUS nicht verhindern. Nächster Schritt ist M07.

Die vorübergehenden 20 Sekunden für drei Git-Testdateien sind entfernt, siehe J06 oben.

## M04b · Löschtest unter Windows in GitHub Actions

Der Test legte 300 Datensätze einzeln an. Jeder Eintrag war eine eigene Transaktion mit eigenem Schreibvorgang auf die Platte.

| Abschnitt, lokal gemessen | Einzeln | In einer Transaktion |
|---|---|---|
| Testdaten anlegen | 382 bis 418 ms | 4 bis 5 ms |
| Löschen und Datei neu aufbauen | 6 bis 7 ms | 6 ms |
| Ganzer Test | 390 ms | 22 bis 33 ms |
| Ganzer Test unter Plattenlast | bis 2.425 ms | bis 442 ms |

**Löschung:** Vor dem Löschen stehen alle vier Suchwörter in der Datenbankdatei, danach keines. Ohne `VACUUM`, ohne `secure_delete` und ohne beides schlägt der Test jeweils fehl, vor und nach der Änderung.

**Sperren:** Hält ein anderes Programm die Datenbank, bricht das Löschen nach gut einer Sekunde ab. Alle Daten bleiben erhalten, ein zweiter Versuch nach der Freigabe löscht vollständig. Ein neuer Test prüft das. Eine Sperre war nicht die Ursache.

Der geänderte Test bestand 25 Wiederholungen ohne und zehn mit Plattenlast. Build und zwei Gesamtläufe mit 340 Tests in 44 Dateien bestanden unter Windows. Das Überschreiten der fünf Sekunden ließ sich lokal nicht nachstellen. GitHub Actions bestätigt den Löschtest: In [Lauf 20](https://github.com/umutlocke/NEXUS/actions/runs/52583570649) bestanden alle Tests unter Windows.

**Weiter offen aus Lauf 19 (973d799):** Unter Windows überschritten drei Tests in tests/clone.test.ts (Zeilen 407, 450, 488) das Zeitlimit. Unter macOS x64 fand `processes` den verwaisten Nachkommen nicht (tests/processes.test.ts:145). Das betrifft die Erkennung übrig gebliebener Prozesse aus M05.

## M05 · Globaler Notstopp

| Bereich | Verhalten beim Notstopp |
|---|---|
| Einzelauftrag, Review, Dateivorschlag | Abbruch, der Auftrag steht als gestoppt im Verlauf |
| Aufgabe | Pausiert mit Speicherpunkt, nach dem Aufheben fortsetzbar |
| Chat und Übergaben | Laufende und wartende Zustellungen stehen auf „Unterbrochen“ und starten nicht von selbst |
| CLI-Prozesse samt Kindern, Klon, Git-Abruf | Beendet |
| Lokale Dienste (Ollama, LM Studio) | Verbindung getrennt, der Dienst selbst läuft weiter |
| Kurze lokale Git-Schritte | Laufen zu Ende, damit kein halber Arbeitsbaum entsteht. Weitere Schritte sind gesperrt. |
| Benutzerterminals | Laufen weiter und werden mit Anzahl genannt |

**Fund im Absturztest:** Unter Windows enden direkt gestartete Prozesse zusammen mit NEXUS, deren eigene Kindprozesse nicht unbedingt. Eine Suche nur nach der gespeicherten Prozess-ID hätte sie übersehen. NEXUS sucht deshalb auch nach Nachkommen.

Der Desktop-Test nutzt echte Leerlaufprozesse statt Modellaufrufen. Er prüft Tastenkürzel bei geöffnetem Dialog, Sperre über den Neustart, Aufheben mit Rückfrage und einen harten Absturz. Ein unbeteiligter Prozess läuft dabei durchgehend weiter. Weitere Tests decken fehlgeschlagenes Speichern der Sperre, wiederverwendete Prozess-IDs, fehlende Systemauskunft und den Abbruch zwischen Git-Abruf und Fast-forward ab.

Build, 339 Tests in 44 Dateien, zwölf RAM-Prüfungen und der Lasttest bestanden unter Windows. Dazu emergency-ui, secrets-ui, smoke, memory-ui, board-ui, chat-ui, results-ui, capabilities-ui, usage-ui, profiles-ui, graph-ui, dashboard-ui, manual-ui, project-ui, beta-ui und collab-ui sowie package und backup-ui mit dem gepackten Programm. Nach der Zusammenführung mit M08a und D1a liefen Build, alle 339 Tests, die Abbruchtests aus M08a, emergency-ui, chat-ui, board-ui, backup-ui und smoke erneut. Der Notstopp selbst ist im gepackten Programm nicht geprüft. Keine Modellaufrufe.

Grenzen: macOS ist nicht geprüft. Der Stopp mit echten Codex- und Claude-Aufrufen ist nicht geprüft, da er Kontingent verbraucht. Nachkommen, die in den letzten drei Sekunden vor einem Absturz entstanden oder deren Elternprozess ebenfalls fehlt, meldet NEXUS nicht. Nächster Schritt ist M06.

## D1a · Chatverlauf in Ausschnitten lesen

`MessageBus.window` liefert Nachrichten um einen Bezugspunkt, vom Anfang oder vom Ende. Zitatvorschau, Empfängerstatus und beantwortete Freebuff-Übergaben sind enthalten. Threads ermittelt SQLite über die Bezüge. Der neue IPC-Kanal heißt `read-window`, `read-room` bleibt erhalten.

Die Abfragepläne nutzen die vorhandenen Indizes für Raum und Bezug. Ein weiterer Index oder eine Migration war nicht nötig. Gebremst haben Einzelabfragen der Empfänger je Nachricht, sie sind zu einer Abfrage zusammengefasst.

Build und 328 Tests in 43 Dateien bestanden. Die neuen Tests vergleichen das Blättern in beide Richtungen und jeden Thread mit dem bisherigen vollständigen Verlauf. Weiter mit D1b in der Oberfläche.

## M08a · Belastungstests und erster Stabilitätsbericht

Drei Skripte unter `tests/stress/` prüfen Datenmengen, Abbrüche und das echte Electron-Fenster mit künstlichen Daten. Der [Bericht](../reviews/M08-STABILITAET.md) enthält Messwerte, fünf Befunde (D1 bis D5) und Grenzen.

Unter Windows bestanden Build, 323 Tests in 42 Dateien und alle drei Belastungsskripte. 25 harte Abstürze beim Schreiben verloren keinen der 1.372 bestätigten Datensätze. Speicher und DOM-Knoten blieben über 30 Durchläufe stabil. Bei 10.000 Nachrichten in einem Chat dauert das Öffnen 3,3 Sekunden und jedes getippte Zeichen 163 ms. Keine Modellaufrufe, keine Änderung am Anwendungscode.

Offen für M08 sind D1 und D2, ein mehrstündiger Lauf, macOS und das gepackte Programm.

## M04b · Aufbewahrung, Löschung und Exportregeln

| Daten | Regel |
|---|---|
| Aufträge, Chats, abgeschlossene und abgebrochene Aufgaben | Unbegrenzt, bis der Benutzer sie nach Alter löscht |
| Offene Aufgaben, Gemerktes, verknüpfte Vorgänger | Bleiben beim Löschen erhalten |
| Wissen | Einzeln löschbar wie bisher |
| Verbrauchswerte und Bewertungen | Bleiben, da sie keine Inhalte enthalten und die Grenzen darauf beruhen |
| Automatische Sicherungen im Profil | Auf Wunsch im selben Dialog löschen |
| Eigene Sicherungen und Exporte | Verantwortung des Benutzers |
| API-Schlüssel | Einzeln entfernbar, nie in Sicherung oder Export |
| Verschlüsselung | Nur API-Schlüssel. Für alles andere gilt die Laufwerksverschlüsselung des Systems |

Ein Test sucht nach dem Löschen in den Rohdaten der Datei. Er fand zunächst Reste von Chattexten, obwohl `secure_delete` aktiv war: SQLite hinterlässt beim Umsortieren Kopien in weiter genutzten Seiten. NEXUS baut die Datei nach dem Löschen deshalb mit `VACUUM` neu auf. Die Reihenfolge der Listen bleibt dabei erhalten.

Build, 323 Tests in 42 Dateien, zwölf RAM-Prüfungen und der Lasttest bestanden unter Windows. Dazu backup-ui und package mit dem gepackten Programm sowie secrets-ui, smoke, memory-ui, board-ui, chat-ui, results-ui, capabilities-ui und usage-ui. Keine Modellaufrufe. Offen: macOS samt Schlüsselbund, der Schlüsselspeicher im gepackten Programm und der Nachweis mit einem echten API-Adapter (K03, K04). Nächster Schritt ist M05.

## M04a · API-Schlüssel im Systemspeicher

Verschlüsselte Dateien liegen im Profilordner unter `secrets`, die Tabelle `secret_refs` enthält nur Anbieter, zufällige Kennung und Zeitpunkt. Der Unit-Test nutzt einen Ersatzspeicher. Er prüft Datenbank, Status, Sicherung und Wiederherstellung, gesperrten Speicher, defekte und vertauschte Dateien, Ersetzen, Entfernen und Fehlertexte.

`tests/secrets-ui.mjs` nutzt einen künstlichen Schlüssel und den echten Schlüsselspeicher von Windows. Nach Neustart ließ sich die Datei entschlüsseln. Der Schlüssel stand weder in der Oberfläche noch in einer Datei des Profils. Die Zwischenablage ist im Test ersetzt.

Build und 319 Tests in 41 Dateien unter Windows bestanden, dazu secrets-ui, manual-ui, profiles-ui, graph-ui, capabilities-ui, backup-ui und beta-ui. Keine Modell- oder Netzaufrufe. Nicht geprüft sind macOS-Schlüsselbund und gepackte App. Nächster Schritt ist M04b für Aufbewahrung und Löschung.

## M03c · Profilsicherung in der App bedienen

Der Desktop-Test startet NEXUS mit einem künstlichen Altprofil aus 0.3.0. Er prüft die automatische Sicherung vor dem Upgrade, den Abbruch im Dialog, Sichern, Prüfen und Zurückspielen. Danach öffnet er die wiederhergestellte Kopie neben dem laufenden Original und vergleicht Aufträge und Team. Eine beschädigte Sicherung wird abgewiesen, das aktive Profil bleibt bytegleich. Schließen während einer Sicherung hinterlässt einen vollständigen Ordner. Die Darstellung wurde bei 930 × 660 geprüft.

Build und 313 Tests in 40 Dateien unter Windows bestanden, dazu zwölf RAM-Prüfungen und 14 weitere Desktop-Tests (smoke, memory-ui, board-ui, chat-ui, graph-ui, dashboard-ui, beta-run, beta-ui, project-ui, results-ui, capabilities-ui, usage-ui, profiles-ui, manual-ui). Die Desktop-Tests und das Paket liefen auf 474c7d2 mit M03c. Nach dem Zusammenführen mit K06a und K13a liefen Build, alle Vitest-Tests, die RAM-Prüfungen sowie smoke, usage-ui, capabilities-ui und backup-ui erneut, nach K15a Build, alle Vitest-Tests, smoke, profiles-ui und backup-ui. Der Ablauf und `tests/package.mjs` bestanden auch mit dem gepackten Programm unter `release/win-unpacked`. Kein neuer Installer und keine Modellaufrufe. Offen: macOS, A05 mit vollem Datenträger, entzogenem Schreibrecht und Absturz, sowie der Umstieg mit einer Kopie eines echten Profils. Nächster Schritt ist M04.

## K15a · Modellwechsel im bestehenden Profil

Ab 8387ac6 zeigt der Editor Empfänger und Verfügbarkeit, verlangt Bestätigung und bietet eine Rücknahme des letzten Wechsels im selben Verwaltungsfenster. Profil-ID und Aufgabenzuordnung bleiben erhalten. Folgefragen mit geänderter Modellkennung werden auch im Hauptprozess gesperrt. Build, 313 Tests, capabilities-ui und profiles-ui bestanden. Keine Modellaufträge. Dauerhafte Wechselhistorie, Kontowechsel und umfassende Freigaben für Wissen und Chats folgen nach K07 und L02.

## K13a · Modellbewertung im Leitstand

Ab ae4d7b3 zeigt der Leitstand je Kennung, Quelle und Zeitraum die Fallzahlen, Laufzeiten, Fehler und Abbrüche sowie getrennte manuelle Tests, Korrekturen und Urteile. Schema 2 mit lokaler Sicherung vor Upgrade. Build und 312 Tests bestanden. usage-ui nach Präzisierung der Überschrift bestanden. Ohne Live-Aufträge. Offen bleiben bestätigte Modellversionen bei Aliasen und belastbare Vergleichsschwellen. Kein Ranking oder automatisches Routing.

## K06a · Erweiterbare Verbindungsprüfung

Ab 474c7d2 prüft NEXUS registrierte Anbieter mit isolierten Fehlern und Zeitlimit. Verbindungen bietet eine freiwillige npm-Prüfung für Gemini. Build, 311 Tests und capabilities-ui bestanden. Keine Modellaufrufe. Gemini bleibt bis zur Prüfung der Werkzeug- und Kontogrenzen deaktiviert. OpenRouter nach M04/K05 prüfen. Details in SECURITY.md.

## M03b · Profil sichern, prüfen und getrennt wiederherstellen

Eine Sicherung ist ein Ordner mit `nexus.sqlite` und `manifest.json` (Format, Zeitpunkt, App- und Schemaversion, Größe, SHA-256). Die Prüfung umfasst Manifest, Größe, Prüfsumme, SQLite-Integrität, NEXUS-Tabellen und Schemaversion. Beim Zurückspielen wird die Kopie zusätzlich geöffnet und aktualisiert. Schlägt etwas fehl, entfernt NEXUS nur den dafür neu angelegten Ordner.

Getestet mit einem künstlichen Altprofil aus 0.3.0 vom Upgrade bis zur Wiederherstellung, mit einem geöffneten Profil samt Wissen, Projektpfad und Verbrauchsregel sowie mit elf Schadensfällen. Dabei blieb die aktive Datei jeweils bytegleich. Build und 309 Tests in 38 Dateien unter Windows bestanden, ebenso der Desktop-Test. Keine Modellaufrufe.

Grenzen: Projektdateien und Browserdaten der Oberfläche (Entwürfe, angeheftete Chats, Darstellung, Beta-Testliste) sind nicht enthalten. Voller Datenträger, Rechteentzug und Absturz während des Schreibens gehören zu A05 und sind nicht simuliert. macOS ist nicht geprüft.

## Integration K02c und M03a

400633c und 9612f0d zusammengeführt. Beide Einträge in Änderungsprotokoll, Umsetzung und Übergabe erhalten. Verbrauch und Regeln werden gemeinsam mit dem Profilschema eingerichtet.

Build, 294 Tests in 37 Dateien und der Windows-Leitstandtest mit erneutem Öffnen des Profils bestanden. K03 benötigt M04.

## K02c · Verbrauch und Grenzen im Leitstand

Ab fd90b22 zeigt der Leitstand Summen, fehlende Werte und die jüngsten 50 Modellversuche im gewählten Zeitraum. Regeln gelten für das lokale Profil. Frühere Kartenzähler bleiben separat sichtbar. Keine rückwirkende Erfassung oder kalenderbezogene Reservierung.

Build und 291 Tests bestanden. Windows-Tests usage-ui, dashboard-ui, board-ui und chat-ui bestanden. Den Projektfilter im Test nach dem ersten Timeout über seine Bedienelementrolle ausgewählt. Speicherung, Neuladen und erneutes Öffnen des Testprofils geprüft. Keine Live-Aufträge oder Installation. K03 setzt M04 voraus.

## M03a · Schemaversion und Migration in einer Transaktion

Die Version steht in `PRAGMA user_version`, ältere Profile haben den Wert 0, der aktuelle Stand ist 1 (core/schema.ts). Der Test nutzt ein künstliches Profil mit den Tabellen aus 0.3.0. Er prüft Inhalte vor und nach zwei Starts, einen Fehler in einem späten Migrationsschritt mit anschließendem Bytevergleich der Datei und die Ablehnung einer neueren Version.

Build und 294 Tests in 37 Dateien unter Windows bestanden. Keine Modellaufrufe. Grenzen: Ältere NEXUS-Versionen kennen die Schemaversion nicht und öffnen ein neueres Profil weiterhin. Nächster Schritt ist M03b.

## K02b · Grenzen vor jedem Aufruf

Ab a06573d gelten lokal kombinierbare Regeln pro Auftrag, Projekt und Zeitfenster. Fehlende Messwerte bei aktivem Limit stoppen weitere Starts. Pausierte Aufgaben behalten ihren Fortschritt. Bereits laufende Aufrufe können die Grenze überschreiten.

Build und 291 Tests bestanden, einschließlich Neustart, Projekttrennung, Zeitfenster, Chatpause und Wiederaufnahme. Keine Live-Aufträge. Weiter mit K02c im Leitstand.

## K02a · Verbrauch je Adapterversuch

Ab 12ff2da erfasst das lokale Profil Direktaufträge, Prüfungen, Chatziele, Übergaben, Aufgaben, Abstimmungen, Erhöhungen und Dateivorschläge. Wiederholungen zählen separat. Frühere Läufe werden nicht nachgetragen.

Build und 285 Tests bestanden. Nach einer Überschneidung mit paralleler Schemaarbeit nur die drei eigenen History-Zeilen übernommen. Falsche Review-Erwartung korrigiert und den Pausentest mit dem zweiten Aufruf synchronisiert. Keine Live-Aufträge. Weiter mit K02b für Grenzen.

## K01b · Verbindungen und Modellwahl

Ab 1b7aed6 zeigt Verbindungen die Funktionen aller vier Adapter. Die Modellwahl sperrt unpassende Optionen. Der Windows-Test prüft eine ältere Modellkennung vor und nach dem Aktualisieren, lokale Grenzen und die Darstellung bei 930 × 660.

Build und 282 Tests in 35 Dateien bestanden. Unter Windows bestanden außerdem capabilities-ui, board-ui, beta5-ui und smoke einschließlich Terminal. Keine Live-Modellaufrufe und kein neues Installationspaket. Weiter mit K02 für vollständige Verbrauchsdaten.

## K01a · Anbieter erkennen

Ab 5e37ded nutzen Planung, Vorschläge und CLI-Start ein gemeinsames Fähigkeitsprofil. Ein Typfehler im ersten Build führte zur ausdrücklichen Trennung lokaler Schalter von CLI-Textwerten.

Build und 282 Tests bestanden. Über die NEXUS-Suche trotz fehlender direkter Shell-Befehle geprüft. Codex 0.180.0 nennt high als Beispiel, Claude 2.1.332 nennt low, medium, high im unterstützten Bereich. Kein Modellauftrag, keine Garantie für einzelne Kontomodelle. Weiter mit K01b zur Anzeige und Sperre in der Oberfläche.

## Planung K13 bis K15 und Aufgabenverteilung

Ab 7fd0110 sind Modellbewertung, Monatsbudgets und Modellwechsel im Mitarbeiterprofil geplant. Eigene Auftragsdateien unter docs/ki-agenten verweisen auf die gemeinsame Arbeitsliste.

Build und 278 Tests bestanden. Keine Modellaufrufe.

## Codex-Erkennung im installierten Windows-Paket

Der Regressionstest simuliert ein Update mit weiterhin vorhandener Altversion. Der optionale Test `node tests/codex-store-ui.mjs <Pfad-zur-NEXUS.exe>` benötigt die Store-App und eine ChatGPT-Anmeldung. Der Test entfernt den Codex-Suchpfad und `NEXUS_CODEX` ausschließlich im Testprozess und startet die gepackte App mit eigenem Profil. Version 0.180.0 und der sichtbare Status ChatGPT wurden vor und nach „Verbindungen prüfen“ bestätigt. Die Installation erfolgte nach lokaler Sicherung mit SQLite-Integritätsprüfung. Die installierte app.asar stimmte per SHA-256 mit dem geprüften Paket überein. Build, 278 Tests in 34 Dateien und zwölf RAM-Prüfungen bestanden. Kein kostenpflichtiger Auftrag und kein echtes Store-Update ausgelöst.

## PR #1 · Abgleich mit der Workbench

[Beitrag von brkstm](https://github.com/umutlocke/NEXUS/pull/1) mit der bestehenden Integration verglichen. Die Messwerte, Speicheroptimierungen und der UI-Entwurf bleiben in [RAM.md](RAM.md) und [WORKBENCH.md](WORKBENCH.md) dokumentiert. Die Startprüfung lädt nur unterbrochene Aufgaben vollständig. SQLite-Iteratoren, fortlaufende JSONL-Verarbeitung und das Bytebudget der Wissensexporte bleiben erhalten. Windows-Build, 277 Tests in 34 Dateien, zwölf RAM-Prüfungen, Messreihe und Lasttest bestanden. Nächster Schritt ist der Nachweis der Store-Erkennung im Windows-Paket.

## J06 · Fetch und Pull

Der Git-Reiter zeigt im Bereich „Remote und Abgleich“ Remote-Name, Adresse, Branch, Upstream und Abweichung, bevor ein Netzbefehl läuft. gitSync liest diese Daten ohne Netzwerk; ungültige oder Zugangsdaten enthaltende Adressen werden ohne Adressausgabe gemeldet. Abrufen (gitFetch) und Fast-forward (gitPull) verlangen die Sitzungsfreigabe, sind während Klon oder Agentenauftrag gesperrt und je Repository serialisiert. Netzbefehle nutzen die Systemanmeldung, beschränken Protokolle auf HTTPS, SSH und lokale Pfade und laden weder Tags noch Submodule; Aufräumen, Hooks und Wartung sind aus, die Laufzeit ist auf 120 Sekunden begrenzt. Fast-forward wird nur bei sauberem Index und Arbeitsbaum, eingerichtetem Upstream und ausschließlich hinterherhinkendem Branch angeboten. pull ruft zuerst ab, prüft Branch und HEAD erneut und führt nur merge --ff-only --no-edit --no-verify --no-autostash --no-overwrite-ignore gegen die Remote-Commit-ID aus; es entstehen kein Merge-Commit und keine Ablage. Divergenz, ungesicherte Änderungen, ignorierte Dateikollisionen, losgelöster Stand und fehlender Upstream stoppen ohne Verlust. Nach Fast-forward werden Editor, Diff, Index- und Commit-Zustand zurückgesetzt.

Build und 277 Tests in 34 Dateien bestanden, davon 45 Git-Tests (6 neue J06-Tests mit gemeinsamem Bare-Remote und zwei Klonen: Anzeige ohne Netz, Abweichung nach Abrufen, sauberer Fast-forward ohne Merge-Commit und Ablage, Divergenz ohne Verlust, blockierte ungesicherte Änderungen, Schutz ignorierter Dateien, fehlender Upstream, losgelöster Stand, ungültige Adresse und fehlender Remote). tests/project-ui.mjs bestand unter Xvfb: abgewiesene gitFetch/gitPull vor Freigabe, Anzeige und Aktualisierung ohne Netz bei unerreichbarem Remote, Abrufen mit ↑0 ↓1, Datei erst nach Fast-forward, Divergenz mit deaktiviertem Button und ohne Verlust. Keine Modell- oder Live-Aufrufe; nur lokale Repositories. Grenzen: kein Push, keine Konfliktlösung, keine Remote-Branchliste, kein Prune und keine Tags; R7 unter macOS bleibt offen. Nächster Schritt: J07.

## N01 · Aufträge ohne Profil bestätigen

core/roster.ts sammelt die Rückfragen für Anbieter ohne Profil zusammen mit denen der Profile, es erscheint höchstens ein Dialog. Die Startprüfung kündigt ihn an. Zwei neue Unit-Tests prüfen Ablehnung, Folgefrage und gemischtes Review. beta-run prüft zusätzlich die Ablehnung in der App. Die Live-Skripte bestätigen den Dialog selbst, sie laufen weiter nur mit `--use-quota`. Unter Windows bestanden Build, 271 Tests in 34 Dateien, zwölf RAM-Prüfungen, smoke, memory-ui, board-ui, chat-ui, graph-ui, dashboard-ui, beta-run, beta-ui, manual-ui, profiles-ui und results-ui. Keine Modellaufrufe, Live-Skripte und macOS nicht ausgeführt.

## N01 · Lesezugriff von Codex sperren

Gemessen mit Codex 0.180.0 unter Windows und einem lokalen Testserver anstelle des Modells. Ohne Sperren las `view_image` eine Bilddatei außerhalb des Arbeitsordners. Textdateien wies das Werkzeug ab, Shell-Befehle lehnte Codex auf diesem Rechner mangels Freigabe ab. Mit den Sperren aus core/cli-contract.ts sind Shell und Bildwerkzeug nicht mehr vorhanden, die Antwort wird weiter korrekt ausgewertet. tests/codex-tools.mjs enthält die Probe mit Gegenprobe. Sie benötigt eine installierte Codex-CLI und gehört nicht zum Standardtest. Zwei neue Unit-Tests. Unter Windows bestanden Build, 269 Tests in 34 Dateien, zwölf RAM-Prüfungen, smoke, board-ui, chat-ui, beta-run und profiles-ui. Das Paket wurde gebaut und bestand den Pakettest. Kein echter Modellaufruf mit den neuen Optionen, macOS nicht geprüft.

## N01 · Delegationsrecht durchsetzen

core/chat.ts verlangt das Delegationsrecht von jedem Profil einer automatischen Übergabe außer dem letzten. shared/plan.ts plant ohne dieses Recht keinen Modellwechsel, core/runner.ts prüft es vor Start und Fortsetzung. Bestehende Positionen behalten „verboten“. Eine automatische Freigabe gibt es nicht, da ein bewusstes Verbot nicht vom Standardwert zu unterscheiden ist. Sechs neue Tests, bestehende Tests für Übergabe und Modellwechsel erteilen das Recht nun ausdrücklich. Unter Windows bestanden Build, 267 Tests in 34 Dateien, zwölf RAM-Prüfungen sowie smoke, memory-ui, board-ui, chat-ui, graph-ui, dashboard-ui, beta-run, manual-ui, profiles-ui und project-ui. Keine Modellaufrufe, macOS nicht geprüft.

## N01 · CLI-Version prüfen und Fehlerursachen anzeigen

Die Prüfung vergleicht die Argumente, die NEXUS tatsächlich verwendet, mit der lokalen CLI-Hilfe. Eine feste Mindestversion gibt es nicht. Scheitert der Hilfeaufruf, gilt die CLI als nicht bereit. Codex 0.180.0 und Claude Code 2.1.332 wurden als bereit erkannt, Codex 0.167.0 als zu aktualisieren. Strukturierte Meldungen haben bei der Fehlereinordnung Vorrang vor stderr. 16 neue Tests. Unter Windows bestanden Build, 261 Tests in 34 Dateien, zwölf RAM-Prüfungen sowie smoke, memory-ui, board-ui, chat-ui, graph-ui, dashboard-ui, beta-run, manual-ui und profiles-ui. Keine Modellaufrufe. Echte Kontingent-, Anmelde- und Netzwerkfehler sowie macOS sind nicht geprüft.

## N01 · Codex aus dem Microsoft Store finden

core/cli-location.ts übernimmt die Programmsuche aus core/providers.ts und NEXUS.cmd. Der Paketordner wird bei jeder Prüfung neu ermittelt, da Store-Updates ihn wechseln. Modellaufrufe verwenden genau die zuvor geprüfte Datei. Acht neue Tests prüfen Reihenfolge, Update, fremde Pakete, Plattformen und Stopp. Unter Windows bestanden Build, 245 Tests in 33 Dateien und smoke. Vor Ergänzung der Tests bestanden mit demselben Programmcode auch board-ui, chat-ui, graph-ui, memory-ui, beta-run, manual-ui, profiles-ui und der Pakettest. Die gepackte App meldete Codex 0.180.0 ohne NEXUS_CODEX als bereit. Keine Modellaufrufe, macOS nur simuliert.

## N01 · smoke-Test an Profilvorlagen anpassen

tests/smoke.mjs spricht das Feld „Position“ eindeutig an. Unter Windows bestanden Build, 237 Tests in 32 Dateien und test:desktop mit memory-ui, board-ui, chat-ui, graph-ui und smoke. smoke bestand zusätzlich einzeln. macOS nicht geprüft, keine Modellaufrufe. Nächster Schritt ist die Übernahme des Branches in main.

## N01 · Freigabematrix

Die [Freigabematrix](../reviews/FREIGABEMATRIX.md) bewertet Stand 7736f94. Unter Windows bestanden Build, 237 Tests in 32 Dateien, zwölf RAM-Prüfungen, Lasttest und 13 von 14 Oberflächen- und Ablaufskripten. `smoke` schlägt seit T3 wegen einer veralteten Feldauswahl fehl. Das Windows-Paket wurde gebaut, die entpackte App bestand package, profiles-ui und collab-ui. Keine Modellaufrufe, keine Prüfung auf macOS.

## T4b · Linux-Paket und HTTPS für einen Hostinger-VPS vorbereiten

Unter Ubuntu 26.04 in WSL wurde das separate Archiv mit Node 26.15.1 und Caddy 2.11.9 geprüft. SHA-256 des lokal geprüften Archivs `bb14d1b02bf7073b639905e08e90387f7e843e148d2bfa500c966f09347b929b`. Der Archivinhalt enthält keine Teamdaten oder Zugangsschlüssel. Die Caddy-Konfiguration und systemd-Units wurden validiert. Ein temporäres lokales Zertifikat ermöglichte einen HTTPS-Test mit zwei Identitäten. Ohne Schlüssel kam 401, der interne Status blieb über den Proxy verborgen. Nach Sicherung und Wiederherstellung war die Nachricht mit neuen Zugängen weiterhin lesbar. Build und 237 Tests in 32 Dateien einschließlich IP-Limit und separater Windows-Test mit zwei Desktop-Profilen bestanden. Die systemweite Erstinstallation, der tatsächliche Timerlauf, öffentliche DNS-Auflösung und automatische Zertifikatsausstellung sind noch nicht auf einem VPS erprobt.

## T4a · Teamdaten sichern und Zugänge erneuern

Die neue Wartungs-CLI sichert laufende Teamdaten, prüft das Format und wechselt einzelne Schlüssel. Die Probe widerrief den alten Zugang, stellte einen Chat mit neuem Zugang wieder her und wies eine beschädigte Kopie sowie einen bereits belegten Zielpfad ab. Build und 236 Tests in 32 Dateien bestanden. Die Prüfung umfasst den Teamserver, keine privaten App-Profile.

## T3 · Teamchat, Aufgabenübergabe und Agentenvorlagen

Die Teamnachrichten verwenden serverseitige Absender. Aus einer Nachricht lässt sich eine gemeinsame Aufgabe vorbereiten. Ein gespeichertes Agentenprofil öffnet Name und Hinweise im lokalen Editor. Neue Profile bieten Redaktion, Codeprüfung und Projektplanung als Vorlage. Windows-Build und 235 Tests in 31 Dateien bestanden. collab-ui lief in der Entwicklung und mit der gepackten EXE. profiles-ui bestand mit Neustart. Der separate unsignierte Installer wurde gebaut, ohne die bestehende Installation zu ersetzen. SHA-256 `ACC36F5C28DE9A3699AC67083C9912AD28A06266DFBB2F0D7C9196B200F77742`. Ein Test über zwei Geräte und die erneute Mac-Prüfung stehen aus.

## T2 · Gemeinsame Arbeitsbereiche und Synchronisierung vorbereiten

Windows-Build, 234 Tests in 31 Dateien und zwölf RAM-Prüfungen bestanden. tests/collab-ui.mjs prüfte mit zwei isolierten App-Profilen Aufgabenzuweisung, Ersetzen, Versionskonflikt, Kopie, gezielte Übernahme einer privaten Vorschau und Trennen. Die gepackte Windows-App bestand denselben Test sowie results-ui. Tests ohne externe Dienste. Serverneustart, Rollen, Widerruf und konkurrierende Schreibvorgänge sind automatisiert geprüft. Kein aktuelles Mac-Paket und kein öffentlicher Server. [Bedienung und Grenzen](TEAMBEREICH.md).

## T1 · Chats ordnen und Ergebnisse merken

Chats nach Direktnachrichten, Gruppen, ungelesenen und angehefteten Räumen filtern. Suche über Titel und Mitgliedsnamen. Lokale Reaktionen und Lesemarken. Gespeicherte Treffer und Unterhaltungen werden vor der Seitenauswahl gefiltert. Windows-Build, 231 Tests, Ergebnisnavigation und Chatfilter nach Neuladen bestanden. Teamzugriff folgt getrennt.

## Workbench Phase 1 · Paketprüfung bestanden

[GitHub Actions 52280106443](https://github.com/umutlocke/NEXUS/actions/runs/52280106443) für b1f76a6 bestätigt auf Windows x64, macOS arm64 und macOS x64 jeweils 230 bestandene Tests, zwölf RAM-Prüfungen, Lasttest, Beta-Ablauf und Paketstart mit Neustart. Die installierten Pakete bestanden Projektverwaltung, Rechte, Git, Ergebnisfilter und Navigation zu allen vier Quellen. R7 bestand in diesem Lauf einmal je Plattform. Die Pakete sind interne Testartefakte. Es gab keine Veröffentlichung als Release.

## Nachprüfung der Workbench

Der separate Windows-Pakettest für Projekte bestand einschließlich Rechtewechsel, Dateikonflikt, Commit, Branchwechsel und Klonen.

Bei 930 × 660 und 1280 × 840 Pixeln zeigte die Ergebnisansicht mit Testdaten im hellen und dunklen Design keinen horizontalen Überlauf. Die übrigen Ansichten sind damit nicht vollständig visuell abgenommen.

Nach dem ersten Paketlauf wurden Testpfade, Rechteprofil und Datenvorbereitung korrigiert. Der lokale Windows-Build, 230 Tests, zwölf RAM-Prüfungen, Messreihe und Lasttest bestanden erneut. Änderungen an den beiden Pakettests für Projekte und Ergebnisse lösen künftig den Paketworkflow aus.

## Workbench Phase 1 · 0.9.0-beta.7

Die [Workbench](WORKBENCH.md) ergänzt Leitstand, Reviewvergleich, kompakte Aufgabenliste, untere Werkzeugleiste und lokale Ergebnisbibliothek. Die Suche zeigt Aufträge, Chatnachrichten, Aufgaben und aktuelle aktive Wissenseinträge. Treffer lassen sich Projekten zuordnen und am Ursprung öffnen. Kartendetails werden bei Bedarf geladen. Weitere Änderungen betreffen den Graphen und die Verarbeitung von Antwortströmen.

Unter Windows mit Node 26.15.1 bestanden Build, 230 Tests in 30 Dateien, zwölf RAM-Prüfungen, Messreihe und Lasttest. Im lokalen Node-Test betrug der Heap nach Speicherbereinigung nach fünf Zyklen 10,68 MiB und nach 25 Zyklen 10,60 MiB. Daraus lässt sich keine Einsparung für die gesamte Electron-App ableiten. Die [Vergleichsmessung der Vorlage](RAM.md) ist getrennt ausgewiesen.

Bestanden haben die Skripte smoke, board-ui, dashboard-ui, graph-ui, memory-ui, chat-ui, project-ui, profiles-ui, beta5-ui, manual-ui, beta-ui, beta-run und results-ui mit Testdaten. Board und Wissen bestanden nach Korrektur der Dialoge. Der neue Test prüft die Projektfilterung und alle vier Sprungziele auch im separaten Windows-x64-Programmpaket. Der Paketworkflow führt ihn nach der Installation aus. Keine Live-Anbieter. Offen bleiben die visuelle Prüfung beider Farbschemata bei verschiedenen Fenstergrößen und der Vergleich des Renderer-Speichers.

## R2 und R7 · Prüfung unter Windows

Unter Windows bestanden auf 99153cc 224 von 225 Tests, der Modustest zu R2 war wegen einer plattformabhängigen Testvorbereitung rot. R7 bestand sechsmal. Nach der Testkorrektur bestehen Build und 225 Tests in 29 Dateien unter Linux, die 39 Git-Tests zusätzlich mit core.fileMode=false im Modustest. Auf 53cc242 bestanden auch unter Windows alle 225 Tests in 29 Dateien. Offen ist R7 unter macOS. Keine Modellaufrufe.

## Struktur S1 bis S9 · Repository neu geordnet

Build, 207 Tests in 29 Dateien, zwölf Oberflächentests und der Lasttest bestanden vor und nach der Änderung unter Linux. Damit liefen auch die Oberflächentests zu J02 bis J05 erstmals vollständig. Windows und macOS stehen aus. Keine Modellaufrufe. [Bericht](../planung/UMSTRUKTURIERUNG.md)

## R7 · Prozessende und Aufräumen nach Ausgabelimit

Die Git-Ausführung in core/git.ts nutzt spawn statt execFile, begrenzt stdout auf das übergebene Maximum und stderr auf 64 KiB, beendet den Prozess bei Überschreitung mit SIGTERM und nach 200 ms mit SIGKILL und wartet auf exit und close. Auch der Timeout nutzt diesen Weg. Temporäre Verzeichnisse (nexus-index- in snapshotIndex, nexus-git- im Test-afterEach) werden nur direkt unter dem kanonischen tmpdir und ohne Links entfernt; bei EPERM/EACCES/EBUSY/ENOTEMPTY gibt es begrenzte Wiederholungen (8) und danach eine klare Fehlermeldung. Der Regressionstest in tests/git.test.ts scheiterte vorher (4539 ms, Markierung vorhanden) und besteht jetzt; keine Assertions wurden entfernt oder abgeschwächt. Build und 225 Tests in 29 Dateien sowie tests/project-ui.mjs unter Xvfb bestanden; der R7-Regressionstest lief fünfmal auf Linux durch. Windows und macOS waren in dieser Umgebung nicht verfügbar; die Mehrfachprüfung dort steht aus. Keine Modell- oder Live-Aufrufe. Nächster Schritt: R7 unter Windows und macOS prüfen, danach J06 (nicht begonnen).

## R6 · Branch und Tag mit identischem Namen

Die Branchliste nutzt %(refname) statt der mehrdeutigen Kurzform %(refname:short) und parseBranches entfernt refs/heads/ gezielt; %(upstream) wird entsprechend auf Kurzformen abgebildet. Der Regressionstest in tests/git.test.ts prüft Branch other mit Tag other, aktive Markierung, Wechsel hin und zurück sowie volle Referenzen. Build und 224 Tests in 29 Dateien sowie tests/project-ui.mjs unter Xvfb bestanden. Keine Modell- oder Live-Aufrufe. Nächster Schritt: R7.

## R5 · Freigabegrenzen und Klonziel

Git-Schreibaktionen (Vormerken, Commit, Branch anlegen/wechseln) sind im Hauptprozess über Projects.requireWrite an die Sitzungsfreigabe gebunden. Die Freigabe „Bearbeiten erlauben“ umfasst Editor und Git-Schreiben und ist in Dialog, UI-Hinweis und Tooltip benannt; Agenten liefern nur Vorschläge. Klonziel: pick-clone-target bindet die native Auswahl an Pfad und Verzeichnisidentität (bindCloneTarget), clone-repo weist freie oder nicht ausgewählte Pfade ab, Clones.run prüft Identität und Leerstand unmittelbar vor dem Start erneut. Neue Regressionstests in tests/projects.test.ts und tests/clone.test.ts sowie erweiterte IPC-/UI-/Klonprüfungen in tests/project-ui.mjs. Build und 223 Tests in 29 Dateien sowie tests/project-ui.mjs unter Xvfb bestanden. Keine Modell- oder Live-Aufrufe. Nächster Schritt: R6.

## R4 · Sensible Namen

sensitiveName erkennt jetzt .env/.env.*/.envrc, .npmrc, weitere Konfigurations- und Schlüsselnamen sowie private Schlüsseldateien; sensitivePath prüft alle Pfadabschnitte, sensitiveStaged zusätzlich beide Seiten von Umbenennungen. Die UI warnt bei Auswahl, Vormerken und Commit, markiert sensible Umbenennungen und zeigt Inhalte nie in Meldungen. Zwei neue Regressionstests in tests/git.test.ts und eine erweiterte Prüfung in tests/project-ui.mjs decken Unterordner, .env.production, .npmrc, Schlüssel, Umbenennungen und Bestätigungspflicht ab. Build und 221 Tests in 29 Dateien sowie tests/project-ui.mjs unter Xvfb bestanden. Keine Modell- oder Live-Aufrufe. Nächster Schritt: R5.

## R3 · Abweichende Git-Konfiguration beim Klonen

git clone läuft mit -c core.autocrlf=false -c core.eol=native, damit der Klon-Worktree zu NEXUS-Status und -Diff passt und globale Benutzereinstellungen nicht verändert werden. .gitattributes und gespeicherte CRLF-Bytes bleiben maßgeblich. Zwei Regressionstests in tests/clone.test.ts scheiterten vorher mit simulierter globaler autocrlf=true-Konfiguration und prüfen jetzt LF/CRLF/.gitattributes, sauberen Status, echte Änderungen, Diff und Vormerken. Build und 219 Tests in 29 Dateien sowie tests/project-ui.mjs mit simulierter globaler Konfiguration unter Xvfb bestanden. Keine Modell- oder Live-Aufrufe. Nächster Schritt: R4.

## R2 · Bestätigten Inhalt binden

Der Hauptprozess erstellt vor jedem Commit eine Vorschau (previewCommit, Kanal git-commit-preview) und bindet eine einmalige Referenz an Projekt, HEAD, exakte Indexeinträge (Pfad, Modus, Objekt-ID, Stufe) und einen isolierten Baum. Der Commit prüft diese Bindung erneut, erzeugt den Commit mit commit-tree und aktualisiert die Branch- bzw. HEAD-Referenz per CAS; der echte Index wird weder verändert noch zurückgesetzt. Bei Abweichung wird die Referenz verworfen. Eigene Vormerkungen werden als exakte Indexeinträge geführt; fremde oder teilvorgemerkte gleiche Pfade werden vor git add abgewiesen und bleiben erhalten. Schreibbefehle je Repository sind serialisiert. Die Oberfläche sendet nur die Referenz und Bestätigungen und übernimmt die angezeigte Liste aus der Servervorschau. Neue Regressionstests in tests/git.test.ts prüfen geänderten Inhalt, Dateimodus, zusätzliche Datei, beide Seiten einer Umbenennung, fremde Teilvormerkung, Branchwechsel, Projektbindung und gleichzeitige Commits; alle 217 Tests in 29 Dateien und tests/project-ui.mjs unter Xvfb bestanden. Keine Modell- oder Live-Aufrufe. Nächster Schritt: R3.

## R1 · Ignorierte Dateien beim Branchwechsel schützen

git switch läuft mit --no-overwrite-ignore. Liegt im Zielbranch eine versionierte Datei dort, wo lokal eine ignorierte Datei liegt, bricht der Wechsel ohne Änderung an Datei, HEAD, Index oder Branch ab. Fehlt die Option in der Git-Version, erscheint ebenfalls eine klare Meldung. Zwei Regressionstests in tests/git.test.ts decken Kollision, fehlende Option und sauberen Wechsel ab; der Kollisionstest schlug vor der Korrektur reproduzierbar fehl. Build und 209 Tests in 29 Dateien bestanden. Keine Modell- oder Live-Aufrufe. Nächster Schritt: R2.

## J05 · Branches

Lokale Branches werden per for-each-ref gelesen und im Reiter Git als Liste mit Markierung aktiv angezeigt. Branch anlegen prüft den Namen (shared/project.ts validBranchName und gitBranchRequest) und einen vorhandenen Commit und legt den Branch ohne Wechsel am aktuellen HEAD an. Wechseln akzeptiert nur vorhandene lokale Branches und nur, wenn Arbeitsbaum und Index sauber sind; Konflikte, vorgemerkte, geänderte oder neue Dateien verhindern den Wechsel, ohne den Stand zu verändern. git switch nutzt --no-guess, kein autostash und keine Ablage; Hooks sind über core.hooksPath auf dem Nullgerät deaktiviert. Die Kanäle git-branches, git-create-branch und git-switch-branch sind strikt validiert; Schreibkanäle während Klon oder Agentenauftrag gesperrt. Die Oberfläche verweigert den Wechsel bei ungespeichertem Editorentwurf und setzt nach erfolgreichem Wechsel Editor, Diff und Bestätigung zurück. Build und 207 Tests in 29 Dateien bestanden, davon 5 neue in tests/git.test.ts. tests/project-ui.mjs wurde erweitert und lief lokal unter Xvfb durch. Keine Modell- oder Live-Aufrufe. Nächster Schritt: J06.

## J04 · Gezielt vormerken und committen

core/git.ts ergänzt stage und commit für registrierte Projekte. Vormerken akzeptiert nur einzelne Pfade aus Arbeitsbaum oder neuen Dateien (keine Konflikte), führt git add ohne Shell und mit wörtlichen Pfaden aus und vergleicht den Index vorher und nachher (neu, entfernt, fremd vorgemerkt, sensibel). shared/project.ts hält die strikten Schemas gitStageRequest und gitCommitRequest sowie die gemeinsame Namensprüfung sensitiveName und sensitivePath. Commit verlangt die exakt bestätigte Indexliste; unbestätigte oder nachträglich vorgemerkte Dateien führen zur Ablehnung ohne Indexänderung. Fremde Vormerkungen und sensible Namen benötigen eine eigene Bestätigung. Hooks sind deaktiviert (core.hooksPath auf Nullgerät), ebenso Signatur und Wartung; Name und E-Mail kommen aus der Git-Konfiguration des Benutzers. Die Kanäle git-stage und git-commit sind während Klon oder Agentenauftrag gesperrt. Der Reiter Git zeigt Auswahlkästchen, Vormerken, Indexvergleich und Marken; das Commitformular bestätigt die Dateiliste in zwei Schritten, Abbrechen verändert den Index nicht. Build und 202 Tests in 29 Dateien bestanden, davon 6 neue in tests/git.test.ts. tests/project-ui.mjs wurde erweitert und lief lokal unter Xvfb (virtuelles Display) durch. Keine Modell- oder Live-Aufrufe. Nächster Schritt: J05.

## J03 · Repository öffnen und klonen

core/clone.ts prüft Quellen und Zielordner vor dem Start. Erlaubt sind HTTPS ohne Zugangsdaten, SSH (ssh:// und git@host:pfad) und absolute lokale Pfade; http, file, git und ext werden abgewiesen, ebenso Abfrage- und Anhangdaten in der Adresse. Vorhandene lokale Repository-Ordner öffnet weiterhin „Ordner öffnen“ mit Identitätsprüfung. Der Klon nutzt die Systemanmeldung (Credential Helper, SSH-Agent), fragt nicht im Terminal, lädt keine Submodule und startet nur in leere, unverlinkte Zielordner. Belegte, fehlende oder falsche Ziele und Nicht-Repositories lassen fremde Daten unverändert. Nach Erfolg wird der Zielordner als Projekt angemeldet und schreibgeschützt geöffnet. Abbrechen und das Fünf-Minuten-Limit beenden den Klonprozess samt eigener Prozessgruppe; unvollständige Zielordner bleiben liegen. Kanäle pick-clone-target, clone-repo und cancel-clone; Formular im Projektfenster unter Klonen. Build und 196 Tests in 29 Dateien bestanden, davon 8 Klon-Tests. tests/project-ui.mjs wurde erweitert, lief lokal mangels Display aber nicht. Nächster Schritt: J04.

## M01/M02 · Zentrale Rechteprüfung und Datei- und Prozessgrenzen

shared/api.ts erweitert die Positionsrichtlinie auf 15 Einzelrechte; die elf neuen (Dateien lesen, anlegen, bearbeiten, löschen, Terminal, Programme starten, Git, Abhängigkeiten installieren, Aufgaben delegieren, Wissen bearbeiten, kostenpflichtige Modelle) stehen standardmäßig auf „verboten“, bestehende Positionen erhalten keine neuen Freigaben. core/rights.ts entscheidet zentral: Abweichung im Projekt vor Richtlinie der Position. Roster, Chat, TaskRunner und Proposals nutzen dieselbe Prüfung; ein Verbot wirkt auch beim direkten Aufruf. Abweichende Regeln je Rolle und Projekt liegen in project_rights (Kanäle project-rights, save-project-right) und werden im Projektfenster unter Rechte bearbeitet. M02: Git liest .git-Dateien nur mit Ziel innerhalb des Projekts und prüft die Projektidentität vor und nach dem Aufruf; der Editor sperrt Dateien mit besonderen Rechten sowie weitere Schlüsselnamen. Build und 188 Tests in 28 Dateien bestanden, davon fünf Rechte-Tests. Die Electron-UI-Tests wurden angepasst, liefen lokal mangels Display aber nicht. Nächste Schritte: J03 und J04 auf dieser Grundlage.

## J02 · Git-Ansicht und Diff

core/git.ts ergänzt gitDiff: Index, Arbeitsbaum und neue Dateien werden getrennt gelesen; Umbenennungen zeigen rename from und rename to. Externe Diff-Helfer und Textkonverter sind deaktiviert, Pfade gelten wörtlich, Binärdateien liefern keinen Text, große Diffs werden bei 512 KiB gekürzt. Der Projektbereich hat die Reiter Dateien und Git; der Git-Reiter zeigt Branch, Upstream-Abstand, Konflikte, Index, Arbeitsbaum und neue Dateien sowie einen Aktualisieren-Knopf, der Diff erscheint rechts mit farbigen Zeilen. Build und 179 Tests in 27 Dateien bestanden, davon 12 Git-Tests. Der Electron-UI-Test tests/project-ui.mjs enthält Git-Prüfungen, lief lokal mangels Display jedoch nicht. Nächste Schritte: M01/M02 vor J03 und J04.

## J01 · Git-Status lesen

core/git.ts ergänzt den lesenden Statusabruf für registrierte Projekte. Git wird ohne Shell mit fester Argumentliste in einem bereinigten Umgebungsprofil aufgerufen; Porcelain v2 mit NUL-Trennung liefert Branch, Commit, Upstream, Abstand und Einträge (geändert, umbenannt, Konflikt, neu). Fehlende Git-Installation, Ordner ohne eigenes Repository, Besitzerkonflikte, Zeitüberschreitung und zu große Ausgaben liefern klare Fehlermeldungen. Die Projekt-ID wird über Projects.root gegen die registrierte Identität geprüft. Keine Änderung an Dateien, Index oder Netzwerk. Build und 175 Tests in 27 Dateien bestanden, davon 8 neue in tests/git.test.ts. Noch keine Oberfläche; J02 zeigt Branch und Status an.

## Übergabe · 63 offene Punkte mit Umsetzung und Abnahmekriterien dokumentieren

Nach 3827584 die Spezifikation und die dokumentierten Grenzen der Beta mit dem Projektstand abgeglichen. 63 eindeutige Kennungen und die Spalten der Arbeitsliste geprüft. Nur Dokumentation ergänzt. Der erste vorgeschlagene Auftrag J01 ist noch offen.

## Beta I4 · Geprüfte Beta 7 und Anleitung für beide Rechner verlinken

167 lokale Tests in 26 Dateien bestanden. Windows mit separatem Profil von Beta 6 auf 7 aktualisiert und neu gestartet. Paketprüfung auf Windows x64, macOS arm64 und Intel x64 einschließlich Projektexplorer, Vorschau, Konflikt und Rücknahme bestanden. Dialoge im automatischen Projektlauf simuliert. Kein Modellkontingent verbraucht. Echte Freigabedialoge und Live-Vorschläge persönlich prüfen.

## Beta I4 · Windows und Apple Silicon zur internen Prüfung bereitstellen

Windows und Apple Silicon bestanden die Paketprüfung einschließlich Explorer. Unter Windows liefen zusätzlich test:desktop, manual-ui und beta5-ui durch. Die bestehende Freigabe und das neue Speichern blieben getrennt. Intel macOS ist noch ausstehend.

## Beta I4 · Konflikte und Projektgrenzen im Test abdecken

Der Windows-Pakettest prüfte den Editor und den Umstieg einschließlich Neustart. Weitere Tests simulieren eine externe Bearbeitung während der Modellantwort, Schreibversuche über einen Verzeichnislink und separat registrierte Unterordner. Die Schreibfreigabe gilt für den gewählten Projektverweis inklusive seiner Unterordner. Eine weitere Registrierung startet gesperrt.

## Beta I4 · Paketkandidat 0.9.0-beta.7 mit Projekttest bauen

Der Paketworkflow führt zusätzlich tests/project-ui.mjs mit dem konkreten Programm aus. Die native Auswahl und Einwilligung werden im Test simuliert. Der Umstieg akzeptiert jetzt Beta 6. YAML geprüft. Paket- und Upgrade-Ergebnisse folgen.

## Beta I3c · Dateianlage und Neustart separat absichern

Bei der Durchsicht fiel auf, dass ein führender Schrägstrich beim Zerlegen eines Eingabepfads eine leere Elternangabe erzeugte. Nun prüft der Hauptprozess sämtliche Segmente vor der Anlage. Test bestätigt, dass keine Datei im Projekt entsteht. Der Neustarttest prüft Lesbarkeit und erloschene Schreibfreigabe.

## Beta I3b · Agentenentwürfe im Editor prüfen und verwerfen

Der Entwicklungsmodus des Projekttests erzeugt ein Testprofil in einer temporären Datenbank. Der Testanbieter prüft Dateiname und Auftrag. Erst nach geprüfter Vorschau kann ein Entwurf gespeichert werden. Bei Abbruch und Verwerfen erfolgt kein automatischer Schreibzugriff.

## Beta I3a · Agentenvorschläge pro Datei autorisieren und prüfen

Der Dienst prüft Projektfreigabe, aktive Position, Kontext- und Onlinerecht, Modellbereitschaft und Inhaltsstand. Der Auftrag ist auf eine gespeicherte Datei bis 24.000 Zeichen begrenzt. Getestet wurden Ablehnung, gesperrter Kontext, Abbruch, konkurrierende Aufträge und ungültige Antworten. Keine Live-Inferenz.

## Beta I2b · Explorer, Texteditor und Änderungsvergleich bedienen

Der Windows-Oberflächentest prüft Lesemodus, Entsperren, Sperren, CRLF, Vorschau, Speicherung, Rücknahme, externe Änderung, Neuanlage und Vergessen. Vergleich zeigt den zusammenhängenden Bereich von der ersten bis zur letzten abweichenden Zeile. Schutz beim Schließen ergänzt. Kein automatisches Speichern.

## Beta I2a · Schreibfreigabe, Versionsprüfung und Rücknahme absichern

Der Hauptprozess vergleicht den Inhaltsstand vor der Ersetzung erneut. Ein temporärer Nachbar wird umbenannt. Die letzte Originalfassung bleibt nur im Hauptspeicher. Tests prüfen doppelte Anlage, verweigerte Rechte, konkurrierende Entwürfe und externe Änderungen.

## Beta I1 · Lokale Projektordner und begrenzten Dateizugriff einführen

Der Hauptprozess prüft Dateityp, Pfadkomponenten, Ordneridentität, Größe und UTF-8. Tests für mehrere Projekte, Vergessen, Ausbrüche, Junction, Hardlink und Binärdaten. Keine Inhalte in der Projekttabelle. Schreiben folgt in I2.

## Beta H4 · Geprüfte Beta 6 für Windows und macOS verlinken

153 Tests in 25 Dateien bestanden. Unter Windows wurden test:desktop, die manuelle Freebuff-Übergabe mit Testdaten, das entpackte Programm, der Umstieg von Beta 5, Neustart und der neue Auswahldialog geprüft. GitHub prüfte Windows x64, macOS arm64 und macOS x64 einschließlich Paketstart, Profilaustausch, Dashboard, Skill-Katalog und Auswahl der Abstimmung. Die eigentliche Abstimmung wurde mit Testadaptern geprüft. Keine Live-Inferenz.

## Beta H4 · Wiederaufnahme und Verbrauchsgrenzen absichern

12 Router-Tests bestanden. Nach deaktiviertem Ersatzprofil wird der alte Plan abgewiesen. Fehlende Tokenangaben bei gesetztem Limit pausieren vor der Stimme. Entfernen der Automatik löst die Bindung des Checkpoints. Lokal test:package, beta-upgrade und beta5-ui am entpackten Windows-Programm erfolgreich.

## Beta H4 · Paketkandidat 0.9.0-beta.6 bereitstellen

Der plattformübergreifende Pakettest prüft zusätzlich die Voreinstellung, die Auswahl beider Abstimmungsvarianten und die Rückkehr zur lokalen Rechnung. Der Umstiegstest akzeptiert jetzt auch Beta 5. Paket- und Umstiegsergebnisse folgen.

## Beta H3 · Abstimmung im Board auswählen und Empfänger prüfen

Simulierter Durchlauf in Electron mit drei Profilen. Atlas beantragte den Wechsel, Beta stimmte zu und Delta lieferte das Ergebnis. Mit dem Abschlussreview wurden genau vier Aufrufe gezählt. Der Test überprüft auch die angezeigte Alternative vor dem Start.

## Beta H2 · Prüfentscheidung, Modellwechsel und Pausen ausführen

27 gezielte Tests bestanden. Bei aktivierter Abstimmung gehen Titel, Schritt, Kriterien, Kurzgrund und Ziel an das Prüfprofil. Ein gültiges Ja erlaubt genau einen neuen Versuch, Ablehnung oder ungültige Stimme führt zur Rückfrage. Ersatz erhält den ursprünglichen Schritt. Antrag und Zustimmung bleiben bei Limitpausen erhalten. Die reguläre Abschlussprüfung bleibt separat. Keine Live-Aufrufe.

## Beta H1 · Abstimmung und Ersatzmodell im Plan festlegen

Der Plan berücksichtigt nur verfügbare, erlaubte Alternativen aus dem Pool mit höherer Leistungseinstufung. Ein fester Verantwortlicher schließt Ersatz aus. Tests prüfen feste Bindung, lokale Grenze und strenge Antwortform. Keine Modellaufrufe.

## Beta G4 · Geprüfte Pakete und Umstieg für Beta 5 dokumentieren

Build und 144 Tests in 25 Dateien bestanden. Windows lokal mit test:desktop, test:package und beta5-ui am entpackten Programm geprüft. beta-upgrade bestätigte Team, Aufgaben, Räume und Notizhistorie nach dem Umstieg von Beta 4 und erneutem Start. GitHub prüfte Last, Beta-Ablauf und Pakete einschließlich Skills und 408 ohne Modellaufruf auf Windows x64, macOS arm64 und x64. Keine Live-Inferenz. Die lokalen Anbieter wurden mit simulierten Antworten geprüft.

## Beta G4 · Paketkandidat 0.9.0-beta.5 prüfen

Der Paketbau übernimmt skills/*/SKILL.md. Ergänzter Pakettest lädt den Katalog und prüft das lokale Rechnen mit privatem Entwurf. YAML geprüft. Umstieg und Paketabnahme stehen aus.

## Beta G3 · Modellpool und lokale Berechnung im Board anbieten

Der Windows-Test mit temporärem Profil prüft Skill-Einfügung, privaten Entwurf, 17 × 24 mit null Aufrufen und die Anzeige nach Neuladen. Vorschau nennt Profil, Modell, angeforderte Stufe und mögliche Erhöhung. CLI-Unterstützung ist modellabhängig. Keine selbstständige Weitergabe an ein anderes Profil.

## Beta G3 · Modellwahl und begrenzte Hochstufung je Schritt

Bei aktivierter Automatik bestimmt eine lokale Regel pro Schritt die Zielstufe. Modellvorschläge für eine Erhöhung akzeptiert nur ein enges JSON-Format. Höchstens ein weiterer Aufruf desselben Profils ist zulässig. Tests decken Pause, Fortsetzen und Rückfrage ab. Der reine Rechenpfad verarbeitet zwei ganze Zahlen ohne Modell.

## Beta G2 · Ollama und LM Studio in Profile und Aufträge einbinden

Anbieterauswahl, lokale Profile, Rollenprüfung, Chat, Board und Dashboard erweitert. Die Erkennung fragt nur lokale Metadaten ab. Tests mit simulierten Diensten und lokaler Review-Zuordnung. Kein Live-Modell gestartet. Für die nächste Stufe dient die erkannte Modellliste als Eingang.

## Beta G2 · Lokale Modelladapter und Streaming prüfen

Vier Tests prüfen lokale Erkennung, Cloud-Ausschluss, Streaming, fehlende Zähler, Abbruch und Fehler. Ollama nutzt /api/tags, /api/show und /api/chat. LM Studio nutzt geladene Instanzen und /v1/chat/completions. Keine Downloads oder Live-Inferenz.

## Beta G1 · Skills in Auftrag, Board und Übergabe verwenden

Drei Katalogtests einschließlich eines Laufs mit zwei Profilen und gleicher Skill-Version bestanden. tests/manual-ui.mjs prüfte die manuelle Übergabe mit dem Katalog. Automatik gilt pro Board-Schritt, manuelle Auswahl für den ganzen Plan. Paketprüfung in G4.

## Beta G1 · Gemeinsame Anleitungen pro Schritt prüfen

Der Hauptprozess prüft den Katalog beim Start und vergleicht den Plan einschließlich Skill-Version und Inhaltskennung vor dem Lauf. Tests prüfen fehlerhafte Dateien und Auswahl. UI und Paketaufnahme folgen.

## Beta G2a · Freebuff-Übergabe im Chat mit Vorschau und Rückgabe anbieten

Unter Windows bestanden der neue Electron-Test mit zwei Räumen und Neustart sowie der bestehende Chat-Test. Geprüft wurden Abbruch, Auswahl, bearbeitete Vorschau, leere Antwort, Zuordnung und Speicherung ohne Zustellung. Die echte Systemzwischenablage, Freebuff-Sitzung und macOS wurden in G2a nicht live geprüft.

## Beta G2a · Manuelle Aufträge und Antworten lokal zuordnen

Manuelle Einträge verwenden die vorhandenen Nachrichten und Threads ohne Empfänger. Eine Transaktion prüft den offenen Auftrag und seinen Raum. Typprüfung und beide neuen Tests bestanden. Die Oberfläche folgt.

## Beta G · Manuelle Freebuff-Übergabe für Beta 5

Planung und Abnahmekriterien für die Übergabe ergänzt. Der Ablauf soll mit künstlichen Chats ohne Live-Anfrage prüfbar sein. Noch keine Änderung am Programm oder am Terminal.

## Beta G · Planung für Beta 5

Planungsstand nach Beta 4. Bestehende Profilwahl, Aufgabenplaner und Anbieterübergabe geprüft. Offizielle Schnittstellen für Ollama und die Nutzungsbedingungen von Freebuff abgeglichen. Der [Arbeitsplan](../beta/BETA5.md) enthält Abnahmekriterien für jede Teilphase. Keine Änderung der laufenden App, keine Installation und keine Modellanfrage. Als Nächstes den gemeinsamen Skill-Katalog mit Tests umsetzen.

## Beta F3 · Interne Beta 0.9.0-beta.4

Lokal bestanden Build und 131 Tests in 21 Dateien. Unter Windows bestanden außerdem alle fünf bisherigen Desktop-Abläufe, der neue Dashboard-Test, der Pakettest und der Profilwechsel. Der [GitHub-Lauf](https://github.com/umutlocke/NEXUS/actions/runs/51869514959) prüfte am Paketstand 17fbcd7 jeweils 130 Tests, Lasttest, lokale Beta-Abläufe, Installation bzw. DMG, Neustart, Profilaustausch und Dashboard auf Windows x64, macOS arm64 und macOS x64. Der zusätzliche lokale Test prüft die Auswahl der stärksten Verbindungen. Keine Modellaufrufe. Die Prüfung umfasst keine Freigabe zur öffentlichen Verteilung.

## Beta F3 · Profilwechsel und Begrenzung der Vorschau

Lokal unter Windows x64 bestanden Paketstart, Dashboard und Wechsel von Beta 3 auf Beta 4 im selben temporären Profil. Geprüft wurden Team, Räume, Aufgaben, alte und neue Notizversionen, Freigaben, Berichtsvergleich und Anzeige der übernommenen Karten-ID. Der Test verwendet entpackte Programme. Er prüft keine Aktualisierung einer bestehenden Installation per Setup. Acht Dashboard-Tests bestanden. Bei vier Paaren mit 15 Nachrichten liefert die Vorschau drei Verbindungen mit den Gewichten 6, 5 und 3. Der vollständige Raum blieb unverändert.

## Beta F3 · Paketkandidat 0.9.0-beta.4

Workflow und Upgrade-Test auf Syntax geprüft. Vor dem Hochladen wird das Dashboard mit dem installierten Windows-Programm und den beiden Apps aus den DMGs geprüft. Der lokale Test `npm run test:dashboard` verwendet temporäre Beispieldaten. Der Upgrade-Test prüft die alte Karten-ID in der neuen Übersicht.

## Beta F2 · Aktuelle Chats und Graphvorschau

Windows-Desktop-Test mit künstlichen Daten bestanden. Das sichtbare Dashboard aktualisiert sich bei Änderungen und minütlich. Der Zeitfilter bezieht sich auf den Nachrichtenzeitpunkt. Gezeigt werden maximal vier Räume und die drei häufigsten Paare. Die Auswahl der Räume und das Öffnen des Graphen lösen keine Modellanfrage aus. Paketprüfung folgt.

## Beta F2 · Chataktivität der letzten 24 Stunden

Sieben Dashboard-Tests bestanden. Zeitgrenze, Mehrfachempfänger, ausgefallene Zustellung, Pause und erfolgreiche Übergabe sind geprüft. Im lokalen Lasttest mit 2.000 Notizen und 1.000 Karten dauerte das Auslesen des Dashboards 5 ms. Der Messwert gilt für diesen Durchlauf ohne Chatverlauf.

## Beta F1 · Dashboard und Aufgabenwechsel

Ein gemeinsamer Navigationszustand verhindert, dass sich Dashboard und andere Ansichten überlagern. Im Board öffnet das Ziel einmalig nach dem Laden. Systemstatus, aktive Profile, Teilmessungen und Filter wurden in Electron geprüft, auch im hellen Modus bei 930 × 660. Kein Modellaufruf. Die Chatdaten folgen in F2.

## Beta F1 · Datenbasis für das Dashboard

Strikte Typprüfung und vier Tests für die Datenbasis bestanden. Anbieterverträge bleiben unverändert. Ohne Messung darf die Oberfläche keinen Preis annehmen. Noch offen sind die Anzeige und die Desktop-Prüfung.

## Beta E3 · Interne Beta 0.9.0-beta.3

Lokal bestanden der Build, 123 Tests in 19 Dateien und alle fünf Desktop-Abläufe unter Windows einschließlich Profilverwaltung und Terminal. Zum Paketstand f537b07 gehörten 122 Tests. Der zusätzliche lokale Test prüft die Beispieldatei. Im [GitHub-Lauf](https://github.com/umutlocke/NEXUS/actions/runs/51866820981) bestanden Windows x64, macOS arm64 und macOS x64 die Tests einschließlich Lastprüfung, lokaler Beta-Abläufe, Paketstart, Neustart und Profilaustausch. Alle drei Archive wurden bereitgestellt. Kein Live-Aufruf. Die Windows-Installationsprüfung lief auf dem GitHub-Runner. Lokal wurde das entpackte Programm geprüft.

## Beta E3 · Gemeinsame Testprofile und Windows-Umstieg

Lokal unter Windows x64 bestanden Paketstart, Neustart und der Übergang von 0.9.0-beta.2 auf 0.9.0-beta.3 im selben temporären Profil. Team, Räume, Aufgaben, Notizversionen und Freigaben blieben erhalten. Ein alter Bericht blieb vergleichbar, die neue Testliste startete leer. Der Test prüft die Übernahme des Profils, keine Aktualisierung einer vorhandenen Installation durch den Assistenten. Der gepackte Profilaustausch mit zwei isolierten App-Profilen bestand ebenfalls. Sieben Tests für das Dateiformat und die Speicherung einschließlich der Beispieldatei bestanden.

## Beta E3 · Paketkandidat 0.9.0-beta.3

Paketversion und Lockdatei angehoben. Der Upgrade-Test unterstützt jetzt auch Beta 2. Die Windows- und Mac-Jobs führen den Profilaustausch am installierten bzw. kopierten Programm vor dem Hochladen aus. YAML und JavaScript auf Syntax geprüft. Der lokale Test ist mit `npm run test:profiles` wiederholbar. Paketabnahme steht aus.

## Beta E2 · Positionen und Rechte vor der Aktivierung prüfen

Die 17 Vorlagen stehen beim Anlegen zur Verfügung. Am Profil zeigt NEXUS Beschreibung und Rechte der gewählten Position an. Änderungen an einem inaktiven Profil müssen vor der Aktivierung gespeichert werden. Build und 122 Tests bestanden. Unter Windows prüfte `node tests/profiles-ui.mjs` den Import, die bearbeitete Reviewer-Vorlage, die Sperre für Online-Aufrufe, die separate Aktivierung und den Neustart. Kein Modellaufruf.

## Beta E2 · Vorlagen und Aufgabenbeschreibung

Alle 17 Vorlagen aus Abschnitt 4 sind als unabhängige Entwürfe verfügbar. Drei neue Tests prüfen gültige Vorlagen, die Trennung von lokalen Beschreibungen und Modellkontext sowie die Rücknahme einer Position bei Speicherfehlern. Die UI folgt als nächster Schritt.

## Beta E1 · Agentenprofile austauschen

Build, 119 Tests und der Windows-Test mit einer tatsächlich gespeicherten Profildatei bestanden. Geprüft wurden Vorschau, Namenskonflikt, ungültige Datei, unterschiedliche Übernahme der Rollenhinweise, Mindestbreite und Neustart. Die beiden Testprofile liefen auf demselben Rechner. Eine echte gemeinsame Erprobung ist offen.

## Beta E1 · Zwischenstand zum Profilaustausch

Das neue Format nexus-profiles-1 transportiert maximal 50 Profile als JSON mit höchstens 768 KiB. Sechs Tests prüfen Datenumfang, Eingabegrenzen, Namen, zurückgewiesene Rechte, die Trennung von alten Wissensfreigaben und ein vollständiges Rollback nach einem simulierten Datenbankfehler. Der UI-Anschluss folgt.

## Beta D3 · Interne Beta 0.9.0-beta.2

Der [Paketlauf für bfdc324](https://github.com/umutlocke/NEXUS/actions/runs/51857770025) bestand auf Windows x64, macOS arm64 und macOS x64. Neben 112 Tests, Lasttest und beiden Beta-Proben prüfte jedes System die Paketversion nach dem Neustart. Einzelbericht, Einzelfall und Prüfplan wurden in ein temporäres Profil heruntergeladen und mit den jeweiligen Vorschauen verglichen. Alle drei Pakete wurden als Artefakte bereitgestellt.

Lokal bestanden zusätzlich die fünf Windows-Desktop-Proben einschließlich PowerShell und der Profilwechsel. Der nach dem Paketbau ergänzte Test mit festen Beispielen erhöht den lokalen Stand auf 113 Tests in 17 Dateien. Keine neuen Modellanfragen, keine Nutzerberichte und keine veröffentlichten Issues in dieser Phase.

## Beta D3 · Beispiele für den gemeinsamen Test

Zwei unveränderliche Testdateien bilden das Format der ersten Beta unabhängig vom aktuellen Exportcode ab. Der zusätzliche Test bestätigte fünf gemeinsam bestandene Punkte, eine abweichende Bewertung, eine gemeinsame Blockade und vier offene Punkte. Nur künstliche Beispieldaten, keine Nutzerbefunde. Die Beispiele verändern den Paketstand bfdc324 nicht.

## Beta D3 · Paketkandidat 0.9.0-beta.2

Lokal unter Windows bestanden Paketbau, Downloadprüfung und Profilwechsel zwischen den entpackten Programmen aus Beta 1 und Beta 2. Der Test erzeugte einen künstlichen Bericht mit dem Programm aus Beta 1, bestätigte in Beta 2 die leere neue Liste, die Versionssperre und den Vergleich zweier älterer Berichte. Notizrevisionen, Profil, Berechtigungen, Raum und Karte blieben erhalten. Für die drei Markdown-Downloads prüft der Pakettest den tatsächlichen Dateiinhalt im temporären Testprofil. Die gehostete Prüfung folgt.

Ältere Einträge bis Beta D1 stehen im [Umsetzungsarchiv](UMSETZUNG-ARCHIV.md).

## Geprüfte Referenzen

- [Codex im nichtinteraktiven Modus](https://developers.openai.com/codex/noninteractive/)
- [Claude Code CLI](https://code.claude.com/docs/en/cli-reference)
- [Electron-Sicherheit](https://www.electronjs.org/docs/latest/tutorial/security)
- [SQLite](https://nodejs.org/api/sqlite.html)
- [Kindprozesse](https://nodejs.org/api/child_process.html)
- [Vite](https://vite.dev/guide/)
- [React](https://react.dev/reference/react)
- [TypeScript](https://www.typescriptlang.org/docs/handbook/tsconfig-json.html)
- [Lucide](https://lucide.dev/guide/packages/lucide-react)
- [Vitest](https://vitest.dev/guide/)
- [Playwright Electron](https://playwright.dev/docs/api/class-electron)
- [Zod](https://zod.dev/basics)
