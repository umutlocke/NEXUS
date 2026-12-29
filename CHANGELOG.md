# Änderungen

## Privates NEXUS-Chatarchiv

Basis a2669ba. Lokaler Chatimport und Aufgabenverknüpfungen auf codex/obsidian-chats. Build und 370 Tests bestanden. Windows-Aufgabe und Wiki-Verweise geprüft. Freebuff benötigt einen bereitgestellten Export. Bei Änderungen der lokalen Sitzungsformate den Parser erneut prüfen. Keine Gesprächsinhalte im Repository.

## Obsidian · Automatischer GitHub-Abgleich

Ab 0f908d6 liest vault-sync.mjs die GitHub-Branches über einen separaten lokalen Git-Speicher. Geänderte Branchspitzen erhalten Dokumentation, Chronik und Links im Vault. GitHub-Status.md zeigt den Überblick. Build und 368 Tests bestanden. Windows-Aufgabe bei Anmeldung und alle 15 Minuten erfolgreich getestet. Keine Übertragung lokaler Notizen. Für weitere Rechner den Abgleich separat einrichten.

## Obsidian · Lokale Projektnotizen

Basis bf5146a. Separater Branch codex/obsidian mit lokalem Export der Dokumentation und verknüpfter Git-Chronik. Einzelne geprüfte Notizausschnitte für lokale Direktaufträge. Build, 367 Tests und tests/vault-ui.mjs bestanden. Keine echten Modellaufrufe. Anleitung in README.md. Vor Integration mit parallel bearbeiteten Dateien abgleichen. Die geräteübergreifende Synchronisierung bleibt offen.

## J06 · Git-Tests unter Windows beschleunigen

Drei Tests zum Remote-Abgleich überschritten in Actions-Lauf 19 unter Windows das Zeitlimit. Sie starteten bis zu 64 Git-Prozesse nacheinander. Die Vorbereitung in tests/clone.test.ts und tests/git.test.ts entsteht jetzt einmal und wird kopiert, unabhängige Fälle sind getrennte Tests. Alle Prüfungen bleiben. Die vorübergehenden 20 Sekunden aus M06 entfallen, es gelten wieder fünf Sekunden ohne Ausnahme. Build und 366 Tests in 46 Dateien bestanden.

## M05 · Übrig gebliebene Prozesse auf macOS erkennen

Nach einem Absturz übersah NEXUS auf macOS laufende Nachkommen, deren Elternprozess schon beendet war. Das war ein Fehler in der App, nicht im Test (Actions-Lauf 19). Die Erkennung berücksichtigt jetzt, dass das System dort nur ganze Sekunden nennt. Fremde Prozesse und Terminals bleiben ausgenommen. Unter Windows ändert sich nichts. Der Oberflächentest zum Notstopp wartet außerdem nicht mehr auf einen Klick von Hand.

## D1b · Lange Chats ohne Verzögerung

Chats laden nur noch den sichtbaren Ausschnitt und beim Scrollen weitere Nachrichten. Bei 10.000 Nachrichten sinken das Öffnen von 2,6 Sekunden auf 33 ms, das Tippen von 159 auf unter 1 ms und der Speicher des Fensters von 1.036 auf 220 MiB. Neu sind „Zum Anfang“ und „Zu den neuesten Nachrichten“. Beim Lesen älterer Nachrichten springt die Ansicht nicht mehr ans Ende. D1 und D2 aus M08a sind damit behoben. Build und Tests bestanden. [Messwerte](docs/reviews/M08-STABILITAET.md#lange-chats-nach-der-optimierung)

## M06 · Manipulierte Inhalte

Fremde Inhalte lösen in NEXUS weder Programme noch Freigaben aus. Die wichtigste Korrektur betrifft Projektordner aus fremder Hand: Bisher konnte deren Git-Konfiguration schon beim Anzeigen des Status eigene Programme starten. NEXUS schaltet sie jetzt ab und sperrt Vormerken, Branchwechsel, Abrufen und Fast-forward, wenn sie davon abhängen. Projekte mit Git LFS oder eigenen Verbindungseinstellungen in der Projektkonfiguration brauchen für diese Schritte das eigene Terminal. Namen und Importe mit unsichtbaren Steuerzeichen weist NEXUS ab. Sicherungen mit fremden Datenbank-Auslösern lassen sich nicht zurückspielen. Neuer Test `npm run test:hostile`. Build und 357 Tests in 46 Dateien bestanden. Weiter mit M07.

## M04b · Löschtest unter Windows in GitHub Actions

Der Test zur sicheren Löschung überschritt in den Actions-Läufen 17, 18 und 19 unter Windows das Zeitlimit. Ursache waren die Testdaten, nicht die Löschung. Der Test legt sie jetzt in einer Transaktion an. Zeitlimits und Anwendungscode sind unverändert. Build und 340 Tests in 44 Dateien bestanden.

## M05 · Globaler Notstopp

**Notstopp** in der Kopfzeile oder Strg/Cmd+Umschalt+X beendet alle Aufträge und die dafür gestarteten Programme. Danach startet nichts Neues, auch nicht nach einem Neustart von NEXUS, bis der Notstopp ausdrücklich aufgehoben wird. Unterbrochene Aufgaben lassen sich fortsetzen, offene Zustellungen bleiben sichtbar. Eigene Terminals laufen weiter. Nach einem Absturz zeigt NEXUS übrig gebliebene Prozesse und beendet sie auf Wunsch. Schema 4. Build und 339 Tests in 44 Dateien bestanden. Weiter mit M06.

## D1a · Chatverlauf in Ausschnitten lesen

Der Datenkern liest einen Chat oder Thread jetzt in Ausschnitten von höchstens 121 Nachrichten. Bei 10.000 Nachrichten dauert das 0,6 statt 49 ms und überträgt 0,1 statt 8,4 MiB. Die Oberfläche nutzt den Weg ab D1b. Build und 328 Tests in 43 Dateien bestanden.

## M08a · Belastungstests und erster Stabilitätsbericht

Neuer Test `npm run test:stress` für bis zu 200 Projekte, 400 Agenten, 4.000 Aufgaben und 20.000 Chatnachrichten sowie für Verbindungsabbrüche und Abstürze. Keine bestätigten Datensätze verloren, kein Speicherleck gefunden. Sehr lange Chats reagieren träge (D1, D2). Der Anwendungscode ist unverändert. Build und 323 Tests in 42 Dateien bestanden. M08 bleibt teilweise offen. [Bericht](docs/reviews/M08-STABILITAET.md)

## M04b · Aufbewahrung, Löschung und Exportregeln

Der Bereich **Sicherung** in der Fußleiste heißt jetzt **Daten** und bietet zusätzlich **Verläufe löschen** nach Alter. Vor dem Löschen zeigt NEXUS die Anzahl und fragt nach. Gemerktes, offene Aufgaben und alles, worauf Verbleibendes verweist, bleiben erhalten. NEXUS löscht nichts von selbst. Gelöschte Inhalte werden auch aus der Datenbankdatei entfernt. M04 ist damit unter Windows umgesetzt. Build und 323 Tests in 42 Dateien bestanden. Weiter mit M05.

## M04a · API-Schlüssel im Systemspeicher

Unter **Verbindungen → API-Schlüssel** übernimmt NEXUS einen Schlüssel für OpenAI oder Anthropic aus der Zwischenablage und verschlüsselt ihn mit dem Schlüsselspeicher des Systems. SQLite, Profilsicherungen und Oberfläche enthalten ihn nicht. Ohne lesbaren Schlüssel startet der zugehörige Adapter nicht. Exporte und Teameinträge mit erkennbaren Schlüsseln werden gestoppt. Schema 3. Die Kopiermeldung im manuellen Chat wartet jetzt auf den tatsächlichen Kopiervorgang. Build und 319 Tests in 41 Dateien bestanden. API-Aufträge folgen mit K03 und K04.

## M03c · Profilsicherung in der App bedienen

In der Fußleiste gibt es den Bereich **Sicherung** mit **Jetzt sichern**, **Sicherung prüfen** und **In neuen Ordner**. Die Ordner werden in nativen Dialogen gewählt. Beim Schließen des Fensters wartet NEXUS auf eine laufende Sicherung. M03 ist damit unter Windows umgesetzt. Build, 313 Tests in 40 Dateien und der neue Test `npm run test:backup` bestanden, auch mit dem gepackten Windows-Programm. Weiter mit M04.

## K15a · Modellwechsel im bestehenden Profil

Ab 8387ac6 zeigt der Editor Empfänger und Verfügbarkeit, verlangt Bestätigung und bietet eine Rücknahme des letzten Wechsels im selben Verwaltungsfenster. Profil-ID und Aufgabenzuordnung bleiben erhalten. Folgefragen mit geänderter Modellkennung werden auch im Hauptprozess gesperrt. Build, 313 Tests, capabilities-ui und profiles-ui bestanden. Keine Modellaufträge. Dauerhafte Wechselhistorie, Kontowechsel und umfassende Freigaben für Wissen und Chats folgen nach K07 und L02.

## K13a · Modellbewertung im Leitstand

Ab ae4d7b3 zeigt der Leitstand je Kennung, Quelle und Zeitraum die Fallzahlen, Laufzeiten, Fehler und Abbrüche sowie getrennte manuelle Tests, Korrekturen und Urteile. Schema 2 mit lokaler Sicherung vor Upgrade. Build und 312 Tests bestanden. usage-ui nach Präzisierung der Überschrift bestanden. Ohne Live-Aufträge. Offen bleiben bestätigte Modellversionen bei Aliasen und belastbare Vergleichsschwellen. Kein Ranking oder automatisches Routing.

## K06a · Erweiterbare Verbindungsprüfung

Ab 474c7d2 prüft NEXUS registrierte Anbieter mit isolierten Fehlern und Zeitlimit. Verbindungen bietet eine freiwillige npm-Prüfung für Gemini. Build, 311 Tests und capabilities-ui bestanden. Keine Modellaufrufe. Gemini bleibt bis zur Prüfung der Werkzeug- und Kontogrenzen deaktiviert. OpenRouter nach M04/K05 prüfen. Details in SECURITY.md.

## M03b · Profil sichern, prüfen und getrennt wiederherstellen

Der Hauptprozess kann das lokale Profil auch bei geöffneter App konsistent sichern, eine Sicherung prüfen und in einen neuen Ordner zurückspielen. Vor einer Schemamigration legt NEXUS automatisch eine Sicherung unter `backups/vor-schema-1` im Profilordner an. Defekte, unvollständige, fremde oder neuere Sicherungen werden abgewiesen. Das aktive Profil ist nie ein Ziel. Build und 309 Tests in 38 Dateien bestanden. Weiter mit M03c für die Bedienung.

## Integration K02c und M03a

400633c und 9612f0d zusammengeführt. Beide Einträge in Änderungsprotokoll, Umsetzung und Übergabe erhalten. Verbrauch und Regeln werden gemeinsam mit dem Profilschema eingerichtet. Build, 294 Tests in 37 Dateien und der Windows-Leitstandtest mit erneutem Öffnen des Profils bestanden. K03 benötigt M04.

## K02c · Verbrauch und Grenzen im Leitstand

Ab fd90b22 zeigt der Leitstand Summen, fehlende Werte und die jüngsten 50 Modellversuche im gewählten Zeitraum. Regeln gelten für das lokale Profil. Frühere Kartenzähler bleiben separat sichtbar. Keine rückwirkende Erfassung oder kalenderbezogene Reservierung. Build und 291 Tests bestanden. Windows-Tests usage-ui, dashboard-ui, board-ui und chat-ui bestanden. Den Projektfilter im Test nach dem ersten Timeout über seine Bedienelementrolle ausgewählt. Speicherung, Neuladen und erneutes Öffnen des Testprofils geprüft. Keine Live-Aufträge oder Installation. K03 setzt M04 voraus.

## M03a · Schemaversion und Migration in einer Transaktion

Das lokale Profil trägt jetzt eine Schemaversion. Einrichtung, Migration und Bereinigung nach einem Neustart laufen in einer gemeinsamen SQLite-Transaktion. Scheitert ein Schritt, bleibt die Profildatei unverändert. Ein Profil aus einer neueren NEXUS-Version wird nicht geöffnet. Build und 294 Tests in 37 Dateien bestanden. Weiter mit M03b für Sicherung und Wiederherstellung.

## K02b · Grenzen vor jedem Aufruf

Ab a06573d gelten lokal kombinierbare Regeln pro Auftrag, Projekt und Zeitfenster. Fehlende Messwerte bei aktivem Limit stoppen weitere Starts. Pausierte Aufgaben behalten ihren Fortschritt. Bereits laufende Aufrufe können die Grenze überschreiten. Build und 291 Tests bestanden, einschließlich Neustart, Projekttrennung, Zeitfenster, Chatpause und Wiederaufnahme. Keine Live-Aufträge. Weiter mit K02c im Leitstand.

## K02a · Verbrauch je Adapterversuch

Ab 12ff2da erfasst das lokale Profil Direktaufträge, Prüfungen, Chatziele, Übergaben, Aufgaben, Abstimmungen, Erhöhungen und Dateivorschläge. Wiederholungen zählen separat. Frühere Läufe werden nicht nachgetragen. Build und 285 Tests bestanden. Nach einer Überschneidung mit paralleler Schemaarbeit nur die drei eigenen History-Zeilen übernommen. Falsche Review-Erwartung korrigiert und den Pausentest mit dem zweiten Aufruf synchronisiert. Keine Live-Aufträge. Weiter mit K02b für Grenzen.

## K01b · Verbindungen und Modellwahl

Ab 1b7aed6 zeigt Verbindungen die Funktionen aller vier Adapter. Die Modellwahl sperrt unpassende Optionen. Der Windows-Test prüft eine ältere Modellkennung vor und nach dem Aktualisieren, lokale Grenzen und die Darstellung bei 930 × 660. Build und 282 Tests in 35 Dateien bestanden. Unter Windows bestanden außerdem capabilities-ui, board-ui, beta5-ui und smoke einschließlich Terminal. Keine Live-Modellaufrufe und kein neues Installationspaket. Weiter mit K02 für vollständige Verbrauchsdaten.

## K01a · Anbieter erkennen

Ab 5e37ded nutzen Planung, Vorschläge und CLI-Start ein gemeinsames Fähigkeitsprofil. Ein Typfehler im ersten Build führte zur ausdrücklichen Trennung lokaler Schalter von CLI-Textwerten. Build und 282 Tests bestanden. Über die NEXUS-Suche trotz fehlender direkter Shell-Befehle geprüft. Codex 0.180.0 nennt high als Beispiel, Claude 2.1.332 nennt low, medium, high im unterstützten Bereich. Kein Modellauftrag, keine Garantie für einzelne Kontomodelle. Weiter mit K01b zur Anzeige und Sperre in der Oberfläche.

## Planung K13 bis K15 und Aufgabenverteilung

Ab 7fd0110 sind Modellbewertung, Monatsbudgets und Modellwechsel im Mitarbeiterprofil geplant. Eigene Auftragsdateien unter docs/ki-agenten verweisen auf die gemeinsame Arbeitsliste. Build und 278 Tests bestanden. Keine Modellaufrufe.

## Windows · Codex aus dem Microsoft Store

Bei einem noch vorhandenen alten Store-Pfad prüft NEXUS die aktuelle Paketregistrierung neu. Build, 278 Tests und zwölf RAM-Prüfungen bestanden. Die installierte Windows-App erkannte Codex ohne Eintrag im Suchpfad. Ein Versionswechsel wurde simuliert. Bei der nächsten Store-Aktualisierung die Anzeige erneut prüfen.

## Workbench · PR #1

Den Upload von brkstm mit der aktuellen Ordnerstruktur und den Git-Änderungen bis J06 zusammengeführt. Details der speichersparenden Aufgabenzugriffe ergänzt. Windows-Build, 277 Tests, zwölf RAM-Prüfungen und Lasttest bestanden. Die neue Paketprüfung folgt separat.

## Beta 8 · J06 · Fetch und Pull

Der Reiter **Git** zeigt im Bereich **Remote und Abgleich** Remote-Adresse, Upstream und Abweichung, bevor ein Netzbefehl läuft. **Abrufen** holt den Remote-Stand und aktualisiert die Abweichung; **Fast-forward** übernimmt nur einen sauberen, konfliktfreien Vorsprung ohne Merge-Commit und ohne Ablage. Divergenz, ungesicherte Änderungen und Kollisionen mit ignorierten Dateien stoppen ohne Verlust. Abrufen und Fast-forward benötigen **Bearbeiten erlauben** und sind während Klon oder Agentenauftrag gesperrt. Build und 277 Tests in 34 Dateien sowie tests/project-ui.mjs unter Xvfb bestanden. R7 bleibt bis zur Windows/macOS-Wiederholungsprüfung teilweise.

## N01 · Aufträge ohne Profil bestätigen

Aufträge mit der Auswahl **Standard** fragen jetzt vor dem Start nach. Der Dialog nennt jeden Anbieter und jede Aktion. Bei Ablehnung wird nichts gesendet und kein Auftrag gespeichert. Wer den Dialog vermeiden möchte, verwendet ein Profil, dessen Position die Aktionen erlaubt.

## N01 · Lesezugriff von Codex sperren

Codex startet ohne Shell- und Bildwerkzeug sowie ohne Apps, Plugins, Hooks, Browser- und Computersteuerung. Bisher konnte ein Auftrag lokale Bilddateien lesen. Bietet die CLI diese Sperren nicht an, zeigt NEXUS „Dateisperre nicht verfügbar“ und startet keinen Auftrag. `npm run test:codex-tools` prüft die Sperre ohne Modellaufruf.

## N01 · Delegationsrecht durchsetzen

**Vor der nächsten automatischen Übergabe Rechte prüfen.** „Aufgaben delegieren“ wirkt jetzt bei der automatischen Übergabe im Chat und beim Modellwechsel auf dem Board. Das Recht ist standardmäßig verboten, auch bei bestehenden Positionen. Wer diese Abläufe nutzt, stellt es unter **Agenten verwalten → Positionen & Rechte** auf „Vorher fragen“ oder „Erlauben“. Rechte ohne zugehörige Agentenfunktion und unwirksame Projektregeln sind in der Oberfläche gekennzeichnet.

## N01 · CLI-Version prüfen und Fehlerursachen anzeigen

Fehlt der installierten Codex- oder Claude-CLI eine benötigte Option, zeigt NEXUS „CLI aktualisieren“ statt „Bereit“ und startet keinen Auftrag. Bei fehlgeschlagenen Aufrufen nennt die App bekannte Ursachen wie Kontingent, Anmeldung, Modell, Netzwerk oder eine zu alte CLI.

## N01 · Codex aus dem Microsoft Store finden

NEXUS findet unter Windows die Codex-App aus dem Microsoft Store jetzt selbst. Das gilt auch für das installierte Programm und nach Updates der Codex-App. `NEXUS_CODEX` und der Suchpfad behalten Vorrang. `NEXUS.cmd` setzt die Variable nicht mehr. Eine bereits gebaute Fassung einmal mit `npm start` neu bauen.

## N01 · smoke-Test an Profilvorlagen anpassen

Der Desktop-Test wählt die Position über ihre Beschriftung statt über die Reihenfolge der Felder. Seit T3 schlug er deshalb fehl. Keine Änderung am Programm.

## N01 · Freigabematrix

Die 15 Abnahmekriterien sind für Windows und macOS getrennt mit Nachweisen, Lücken und Prioritäten erfasst. Die [Freigabematrix](docs/reviews/FREIGABEMATRIX.md) empfiehlt noch keine Freigabe für 1.0. Keine Änderung am Programm.

## T4b · Linux-Paket und HTTPS für einen Hostinger-VPS vorbereiten

Separater Paketbau für Ubuntu x64 mit HTTPS-Proxy, Installationsskript, systemd-Diensten und täglicher Sicherung. Die API begrenzt Anfragen pro IP-Adresse. Lokale HTTPS-Probe, 237 Tests und Desktop-Abgleich bestanden. Der öffentliche Betrieb bleibt bis zur Einrichtung eines Hosts aus.

## T4a · Teamdaten sichern und Zugänge erneuern

Betriebsprüfung, Sicherung und Zugangserneuerung für den Teamserver. Build und 236 Tests bestanden. Der öffentliche Betrieb bleibt offen.

## T3 · Teamchat, Aufgabenübergabe und Agentenvorlagen

Teamchat mit Suche und Übernahme als Aufgabe hinzugefügt. Lokale Vorlagen sowie gemeinsame Textvorlagen lassen sich vor dem Anlegen prüfen. Windows-Build, 235 Tests, Teamabgleich und Profilaustausch bestanden. Ausstehend sind der geräteübergreifende Betrieb und der Mac-Pakettest.

## T2 · Gemeinsame Arbeitsbereiche und Synchronisierung vorbereiten

Teambereich mit eigenem Server, drei Rollen, gemeinsamer Aufgabenliste, Texteditor, Suche, Ersetzen, Markdown-Export und Versionskonflikten. Unter Windows bestanden 234 Tests, zwölf RAM-Prüfungen und der Zwei-Profil-Test. Der Betrieb auf zwei physischen Geräten und Mac-Pakete bleiben offen.

## T1 · Chats ordnen und Ergebnisse merken

Chatfilter, Anheften, Lesestatus, lokale Reaktionen, Merker und Unterhaltungsfilter ergänzt. Build, 231 Tests und zwei UI-Läufe bestanden. Synchronisierung folgt in T2.

## Workbench Phase 1 · Plattformprüfung abgeschlossen

Die [Pakete von b1f76a6](https://github.com/umutlocke/NEXUS/actions/runs/52280106443) für Windows x64, Apple Silicon und Intel-Macs bestanden die automatisierten Prüfungen einschließlich Neustart und Ergebnisnavigation. Die interne Versionsnummer bleibt 0.9.0-beta.7. J06 folgt separat.

## Workbench Phase 1 · Pakettests

Die Pakettests verwenden aufgelöste temporäre Pfade und ein eigenes Testprofil für Projektrechte. Der Test für die Seitennavigation legt seine Daten in einer Transaktion an. Unter Windows bestanden Build, 230 Tests, zwölf RAM-Prüfungen und Lasttest. Die erneute Plattformprüfung folgt mit dem Push.

## Workbench Phase 1 · interne Beta 7

- Leitstand, Reviewvergleich, kompakte Aufgabenliste und ausklappbare Werkzeugleiste ergänzt.
- Lokale Ergebnisse durchsuchen, nach Projekt filtern und direkt zur Quelle springen.
- Kartendetails bei Bedarf laden und Antwortströme speicherschonender verarbeiten. Dialoge zeigen erst die geladenen Daten.
- Unter Windows bestanden 230 Tests, zwölf RAM-Prüfungen, Lasttest und Desktop-Prüfungen einschließlich der Suche im Programmpaket. Die plattformübergreifende Paketprüfung und der visuelle Vergleich stehen bei der Integration noch aus. Details im [Protokoll](docs/entwicklung/UMSETZUNG.md).

## Beta J5 · R2 · Modustest unter Windows korrigiert

Der Test für geänderte Dateimodi setzt den Modus direkt im Git-Index und hängt nicht mehr von chmod ab. Die App ist unverändert.

## Struktur · Repository neu geordnet

Die Dokumentation liegt jetzt unter `docs/`, Bilder liegen unter `assets/`. Neu sind eine [Projektübersicht](docs/README.md) und CLAUDE.md. Die Funktionen der App sind unverändert. [Alle Verschiebungen](docs/planung/UMSTRUKTURIERUNG.md)

## Beta J5 · R7 · Prozessende und Aufräumen nach Ausgabelimit

Nach dem Ausgabelimit beendet NEXUS den Git-Prozess zuverlässig und wartet auf exit und close. Temporäre Git-Ordner werden nur im eigenen tmpdir-Bereich, mit begrenzten Wiederholungen und klarer Fehlermeldung entfernt; Aufräumfehler werden nicht verschluckt. Build und Tests bestanden; die Mehrfachprüfung unter Windows und macOS steht aus.

## Beta J5 · R6 · Branch und Tag mit identischem Namen

Die Branchliste verwendet volle Referenzen und entfernt refs/heads/ gezielt. Auch bei einem Tag mit gleichem Namen erscheinen Branchname, aktive Markierung und Wechsel korrekt.

## Beta J5 · R5 · Freigabegrenzen und Klonziel

Vormerken, Commit, Branch anlegen und Branchwechsel verlangen jetzt die ausdrückliche Sitzungsfreigabe im Hauptprozess; die Freigabe umfasst Editor und Git-Schreiben und ist im UI benannt. Klonziele werden an die native Auswahl mit Pfad und Verzeichnisidentität gebunden und vor dem Start erneut auf Identität und Leerstand geprüft; freie oder ausgewechselte Ziele werden abgewiesen.

## Beta J5 · R4 · Sensible Namen

Die Warnung vor dem Vormerken und Commit erkennt nun auch .env, .env.production und weitere .env-Varianten, .npmrc und private Schlüsseldateien in Unterordnern sowie auf beiden Seiten von Umbenennungen. Dateiinhalte werden nicht in Meldungen übernommen; der Namensfilter ist kein vollständiger Geheimnisschutz.

## Beta J5 · R3 · Abweichende Git-Konfiguration beim Klonen

Ein frischer Klon ist auch bei globalem core.autocrlf=true sofort sauber: git clone nutzt für den Checkout core.autocrlf=false und core.eol=native, ohne Benutzereinstellungen zu ändern. LF, CRLF und .gitattributes bleiben wirksam; echte Änderungen werden weiter angezeigt.

## Beta J5 · R2 · Bestätigten Inhalt binden

Die Commit-Vorschau ist im Hauptprozess an Projekt, Referenz, HEAD und den exakten Indexstand mit Inhalt, Dateimodus und beiden Seiten von Umbenennungen gebunden. Committet wird genau der bestätigte Baum per commit-tree und CAS-Referenzupdate ohne Zurücksetzen des echten Index. Fremde Teilvormerkungen werden nicht überschrieben; Schreiboperationen je Repository laufen nacheinander. Bei Abweichung wird die Bestätigung verworfen.

## Beta J5 · R1 · Ignorierte Dateien beim Branchwechsel schützen

Ein Branchwechsel überschreibt keine ignorierten lokalen Dateien mehr: git switch nutzt --no-overwrite-ignore und bricht bei einer Kollision oder fehlender Git-Unterstützung mit Hinweis ab. Datei, HEAD, Index und Branch bleiben unverändert; es gibt keine Ablage.

## Beta J5 · Lokale Branches anzeigen, erstellen und wechseln

Im Reiter Git listet der Bereich **Branches** alle lokalen Branches und markiert den aktiven. Mit **Branch anlegen** entsteht ein neuer Branch am aktuellen Stand, ohne zu wechseln. **Wechseln** ist nur bei sauberem Arbeitsbaum und Index erlaubt und verweigert bei ungesicherten Änderungen, Konflikten oder ungespeichertem Editorentwurf; der aktive Stand bleibt erhalten. Es gibt keine versteckte Ablage und keine automatische Bereinigung; ungültige Namen werden mit Hinweis abgewiesen.

## Beta J4 · Gezielt vormerken und committen

Im Reiter Git lassen sich einzelne Änderungen im Arbeitsbaum oder neue Dateien auswählen und mit **Vormerken** in den Index übernehmen. NEXUS vergleicht den Index vorher und nachher, meldet fremd vorgemerkte Dateien und sensible Namen und markiert sie. Eine Commit-Nachricht und **Commit prüfen** zeigen die vollständige Liste; fremde oder sensible Einträge müssen ausdrücklich bestätigt werden. Erst **Commit ausführen** schreibt den Commit; **Abbrechen** lässt alle Vormerkungen unverändert. Hooks, Signaturprogramme und Wartungsjobs laufen nicht.

## Beta J3 · Repository öffnen und klonen

Im Projektfenster öffnet der Knopf Klonen ein Formular für Repository-Adresse und Zielordner. Erlaubt sind HTTPS-, SSH- und lokale Quellen ohne eingebettete Zugangsdaten; die Anmeldung läuft über das System, Submodule werden nicht automatisch geladen. Geklont wird nur in einen vorhandenen, leeren Ordner; belegte Ziele und falsche Adressen bleiben ohne Wirkung. Nach Erfolg erscheint der Klon als schreibgeschütztes Projekt. Ein laufender Klon lässt sich abbrechen.

## Beta M1/M2 · Zentrale Rechteprüfung und Dateigrenzen

Die Positionsrechte umfassen jetzt 15 Einzelrechte. Neu sind Dateien lesen, anlegen, bearbeiten und löschen, Terminal, Programme starten, Git, Abhängigkeiten installieren, Aufgaben delegieren, Wissen bearbeiten und kostenpflichtige Modelle; sie sind ohne Freigabe verboten. Bestehende Positionen behalten ihre bisherigen Einstellungen und erhalten keine neuen Freigaben. Der Vorschlagsablauf prüft Lesen und Bearbeiten der Datei sowie Kontext und Internetzugriff über die zentrale Rechteprüfung. Im Projektfenster zeigt der Reiter Rechte alle Rollen mit ihrer Regel je Projekt; ohne Abweichung gilt die Position. Dateien mit besonderen Rechten, Git-Verweise aus dem Projekt heraus sowie zusätzliche Schlüsselnamen sind gesperrt.

## Beta J2 · Git-Ansicht und Diff im Projektfenster

Der Projektbereich hat einen Reiter Git. Er zeigt Branch, Abstand zum Upstream und Änderungen getrennt nach Konflikten, Index, Arbeitsbaum und neuen Dateien. Aktualisieren liest den Status neu. Ein Klick auf eine Änderung zeigt den Textdiff mit farbigen Zeilen; Umbenennungen nennen alten und neuen Namen, Binärdateien und gekürzte Diffs werden gekennzeichnet. Externe Diff-Helfer und Textkonverter bleiben aus, Schreibbefehle fehlen weiterhin.

## Beta J1 · Git-Status registrierter Projekte lesen

Der Hauptprozess kann den lokalen Git-Status eines registrierten Projekts abfragen: Branch, Commit, Upstream-Abstand und Einträge in Index und Arbeitsbaum einschließlich Umbenennungen, Konflikten, Leerzeichen und Unicode. Nur lesende Abfrage ohne Shell, ohne Netzwerk und ohne Änderungen an Dateien oder Index. Die Oberfläche folgt in J02.

## Übergabe · 63 offene Punkte mit Umsetzung und Abnahmekriterien dokumentieren

Arbeitsliste für einzelne, manuell betreute Sitzungen mit Freebuff und kurzer Starttext ergänzt. Keine Änderung an der Anwendung.

## Beta I4 · Geprüfte Beta 7 und Anleitung für beide Rechner verlinken

Interne Beta 7 für Windows und macOS verlinkt. Die gemeinsame Checkliste enthält nun einen Projekttest ohne Kontingent. Details in BETA7.md. Externe Modellaufrufe und persönliche Abnahme stehen aus.

## Beta I4 · Windows und Apple Silicon zur internen Prüfung bereitstellen

Die ersten beiden geprüften Beta-7-Downloads sind in BETA.md verlinkt. Die bisherige gemeinsame Downloadtabelle bleibt bis zum Intel-Ergebnis verfügbar.

## Beta I4 · Konflikte und Projektgrenzen im Test abdecken

Zusätzliche Prüfungen für veraltete Agentenantworten, gesperrte Pfade und projektbezogene Rechte. Die Plattformabnahme folgt.

## Beta I4 · Paketkandidat 0.9.0-beta.7 mit Projekttest bauen

Beta 7 geht in die Paketprüfung. Entwicklungstest mit npm run test:projects einschließlich eines simulierten Agentenvorschlags.

## Beta I3c · Dateianlage und Neustart separat absichern

Ungültige Eingaben werden bereits vor dem Anlegen abgewiesen. Ordnerverweise und Schreibschutz beim Neustart sind separat getestet.

## Beta I3b · Agentenentwürfe im Editor prüfen und verwerfen

Der Editor zeigt den Empfänger und weist auf die Übertragung des gesamten Dateitextes hin. Vorschläge lassen sich abbrechen, bearbeiten, verwerfen oder ausdrücklich speichern.

## Beta I3a · Agentenvorschläge pro Datei autorisieren und prüfen

Ein Agent kann nach einmaliger Freigabe einen vollständigen Textentwurf liefern. Ein weiterer Auftrag wartet bis zum Ende oder Abbruch des laufenden Auftrags. Editoranbindung folgt.

## Beta I2b · Explorer, Texteditor und Änderungsvergleich bedienen

Projektwechsel, Ordnernavigation, neue Dateien und Texteditor mit Vergleich unter Projekte. Bei Konflikten bleibt der Entwurf im Editor. Rücknahme für die letzte Ersetzung der Sitzung.

## Beta I2a · Schreibfreigabe, Versionsprüfung und Rücknahme absichern

Dateien exklusiv anlegen, Änderungen bei abweichendem Stand zurückweisen und die letzte Ersetzung zurücknehmen. Kein Löschen von Projektdateien.

## Beta I1 · Lokale Projektordner und begrenzten Dateizugriff einführen

Projektverwaltung mit nativer Ordnerauswahl und UTF-8-Lesezugriff vorbereitet. Die Oberfläche folgt in I2.

## Beta H4 · Geprüfte Beta 6 für Windows und macOS verlinken

Beta 6 ist für interne Tests auf drei Plattformen verfügbar. BETA.md enthält den gemeinsamen Test ohne Kontingent, BETA6.md den Ablauf mit Arbeitsprofil, Prüfprofil und optionaler Alternative. Persönliche Abnahme und Live-Tests stehen aus.

## Beta H4 · Wiederaufnahme und Verbrauchsgrenzen absichern

Zusätzliche Tests für Profiländerungen zwischen Zustimmung und Fortsetzen, Abschalten der Automatik und fehlende Verbrauchswerte. Plattformübergreifende Abnahme folgt.

## Beta H4 · Paketkandidat 0.9.0-beta.6 bereitstellen

Paketkandidat für Beta 6. npm run test:beta6 prüft die Abstimmung in der Entwicklungsfassung. Die Downloads bleiben bis zur Paketprüfung bei Beta 5.

## Beta H3 · Abstimmung im Board auswählen und Empfänger prüfen

Neues Auswahlfeld für die Abstimmung, Vorschau des Ersatzmodells und Aufrufzahlen im Aufgabenboard. Anleitung in BETA6.md. Echte Modellantworten stehen aus.

## Beta H2 · Prüfentscheidung, Modellwechsel und Pausen ausführen

Aufgaben können vor einer Erhöhung das Prüfprofil befragen. Alle Versuche zählen zum Verbrauch. Abschalten der Modellwahl entfernt auch die gespeicherte Konfiguration. Die Oberfläche folgt in H3.

## Beta H1 · Abstimmung und Ersatzmodell im Plan festlegen

Optionale Prüfentscheidung und vorgeplantes stärkeres Modell im Board vorbereitet. Die Bedienung folgt in H3.

## Beta G4 · Geprüfte Pakete und Umstieg für Beta 5 dokumentieren

Interne Beta 5 für drei Plattformen geprüft. BETA.md verlinkt die Pakete und erklärt den Vergleich der Skill-Versionen und lokalen Entwürfe. Persönliche Testberichte und echte Modellläufe stehen aus.

## Beta G4 · Paketkandidat 0.9.0-beta.5 prüfen

Beta 5 geht in die Paketprüfung. Testen aus dem Repository mit npm run test:beta5. Der bisherige Download bleibt bis zur Abnahme verlinkt.

## Beta G3 · Modellpool und lokale Berechnung im Board anbieten

Aufgaben können über eine pro Karte definierte Profilauswahl laufen. Der Nutzer ordnet die Leistungsklassen zu und gibt eine Anpassung der Denkstufe gezielt frei. Die Automatik ist optional.

## Beta G3 · Modellwahl und begrenzte Hochstufung je Schritt

Aufgaben können lokal oder über einen expliziten Pool geplant werden. Feste Profile bleiben vorrangig. Vorschau und Einstellungen folgen.

## Beta G2 · Ollama und LM Studio in Profile und Aufträge einbinden

Ollama und LM Studio mit lokalem Direktauftrag und paarweisem Review. Ohne passende Modelle bleiben die bisherigen Anbieter verfügbar. Keine automatische Installation.

## Beta G2 · Lokale Modelladapter und Streaming prüfen

Lokale Adapter für Ollama und LM Studio vorbereitet. Echte Modellantworten stehen zur Praxisprüfung aus.

## Beta G1 · Skills in Auftrag, Board und Übergabe verwenden

Skills in der Seitenleiste prüfen, lokal entwerfen und in den Auftrag einfügen. Im Board lassen sich bis zu fünf Anleitungen pro Schritt verwenden. Freebuff bleibt manuell.

## Beta G1 · Gemeinsame Anleitungen pro Schritt prüfen

Drei gemeinsame Skills und optierende Auswahl pro Arbeitsschritt vorbereitet.

## Beta G2a · Freebuff-Übergabe im Chat mit Vorschau und Rückgabe anbieten

Manuelle Übergabe unter Chats mit Ziel, optionalem Positionsnamen, ausgewählten Nachrichten, drei Anleitungen und Freitext. Antwort am ursprünglichen Auftrag einfügen und bestätigen. Die Beta-4-Pakete bleiben unverändert.

## Beta G2a · Manuelle Aufträge und Antworten lokal zuordnen

Manuelle Freebuff-Beiträge lassen sich mit einem Ursprungsauftrag verbinden. Noch keine Schaltfläche in der App.

## Beta G · Manuelle Freebuff-Übergabe für Beta 5

[Beta-5-Plan](docs/beta/BETA5.md) um den manuellen Austausch mit Freebuff ergänzt. Die Bedienelemente sind für G2a vorgesehen. Beta 4 bleibt unverändert.

## Beta G · Planung für Beta 5

[Plan für Beta 5](docs/beta/BETA5.md) mit gemeinsamem Skill-Katalog, zusätzlichen Anbietern und automatischer Modellwahl ergänzt. Nur Dokumentation. Beta 4 bleibt die aktuelle geprüfte Version.

## Beta F3 · Interne Beta 0.9.0-beta.4

[Beta 4 herunterladen](https://github.com/umutlocke/NEXUS/actions/runs/51869514959). Das Dashboard zeigt Aufgaben, offene Entscheidungen, verfügbare Messwerte, aktive Profile, Anbieterstatus, aktuelle Chats und eine Graphvorschau. Alle drei Paketprüfungen bestanden. Windows ist unsigniert, macOS ad hoc signiert und ohne Notarisierung. [Anleitung und Grenzen](docs/beta/BETA.md).

## Beta F3 · Profilwechsel und Begrenzung der Vorschau

Profilwechsel unter Windows geprüft. Ein zusätzlicher Test deckt die Rangfolge der Chatverbindungen und die vollständige Nachrichtensumme bei begrenzter Vorschau ab. Die Prüfung der veröffentlichten Testpakete folgt.

## Beta F3 · Paketkandidat 0.9.0-beta.4

Beta 4 geht mit 130 lokal bestandenen Tests in die Paketprüfung. Für die Wiederholung sind Upgrade-Test und Dashboard-Befehl dokumentiert. Bisheriger Download bleibt bis zur Abnahme verlinkt.

## Beta F2 · Aktuelle Chats und Graphvorschau

Dashboard um Chataktivität, Zustellprobleme und einen kompakten Graphen für 24 Stunden ergänzt. Sprünge zu Raum und Graph unter Windows geprüft. Die Übersicht enthält keine Nachrichtentexte.

## Beta F2 · Chataktivität der letzten 24 Stunden

Die lokale Auswertung ermittelt Nachrichten, Zustellprobleme und bestätigte Chatverbindungen für die letzten 24 Stunden. Zeitgrenze und Lasttest bestanden. Die grafische Anzeige folgt.

## Beta F1 · Dashboard und Aufgabenwechsel

Dashboard mit fünf Aufgabenfiltern, direkten Kartenlinks, Anbieterstatus, aktiven Profilen und Messwerten. Windows-Desktop-Test bestanden. Die Summen sind auf die letzten gespeicherten Aufgabenläufe beschränkt.

## Beta F1 · Datenbasis für das Dashboard

Die lokale Übersicht kann Aufgaben, ausstehende Entscheidungen und verfügbare Messwerte abrufen. Vier Tests bestanden. Die Oberfläche folgt im nächsten Schritt.

## Beta E3 · Interne Beta 0.9.0-beta.3

[Interne Beta 3 für Windows x64 und beide Mac-Architekturen](https://github.com/umutlocke/NEXUS/actions/runs/51866820981). Neu sind der lokale Profilaustausch und 17 bearbeitbare Positionsvorlagen. Die Anmeldung und Rechtevergabe bleiben auf dem jeweiligen Rechner. [Anleitung mit Testprofilen](docs/beta/BETA.md). Windows ist unsigniert, macOS ad hoc signiert und ohne Notarisierung.

## Beta E3 · Gemeinsame Testprofile und Windows-Umstieg

Eine [künstliche Beispieldatei](tests/fixtures/beta/Beispiel-Profile.json) und ein Test für die Weitergabe ohne Rollenhinweise ergänzen die Anleitung. Windows-Profilwechsel bestanden. Der abschließende Paketvergleich folgt.

## Beta E3 · Paketkandidat 0.9.0-beta.3

Beta 3 geht nach dem lokalen Profilaustausch-Test in die Paketprüfung. Der Workflow prüft zusätzlich die Zuordnung und Aktivierung eines importierten Profils. Der geprüfte Download bleibt bis zur Abnahme bei Beta 2.

## Beta E2 · Positionen und Rechte vor der Aktivierung prüfen

17 Positionsvorlagen sind im Teamdialog bearbeitbar. Die Rechte der gewählten Position lassen sich direkt am Profil kontrollieren. Die Aufgabenbeschreibung bleibt lokal. Die Windows-Prüfung bestand, die Paketprüfung folgt in E3.

## Beta E2 · Vorlagen und Aufgabenbeschreibung

Optionale Aufgabenbeschreibungen werden zusammen mit der Position gespeichert. Beim Öffnen bestehender Datenbanken bleiben bisherige Positionen und Rechte unverändert.

## Beta E1 · Agentenprofile austauschen

Der Reiter Austausch zeigt eine JSON-Vorschau, schlägt lokale Namen vor und übernimmt Hinweise nur nach Auswahl. Der Standarddateiname ist in .gitignore erfasst. Näheres in [BETA.md](docs/beta/BETA.md).

## Beta E1 · Zwischenstand zum Profilaustausch

Der Profilaustausch erhält ein versioniertes Format und eine gemeinsame SQLite-Transaktion. Importierte Profile starten mit neuen IDs, inaktiv und ohne Position.

## Beta D3 · Interne Beta 0.9.0-beta.2

[Beta 2 herunterladen](https://github.com/umutlocke/NEXUS/actions/runs/51857770025). Windows x64 und beide Mac-Architekturen bestanden die Paketprüfung. Die neue Version vergleicht zwei Einzelberichte, zeigt Abweichungen und erzeugt lokale Prüfpläne und Entwürfe für einzelne Probleme. Die manuelle Erprobung auf beiden Rechnern steht aus.

## Beta D3 · Beispiele für den gemeinsamen Test

Für den ersten Vergleich stehen im Repository [zwei Beispielberichte](tests/fixtures/beta/README.md) mit einem dokumentierten Soll-Ergebnis bereit. Der zusätzliche Kompatibilitätstest hält das bisherige Format fest.

## Beta D3 · Paketkandidat 0.9.0-beta.2

Beta 2 verbindet den Berichtsvergleich mit dem Prüfplan und der Vorbereitung einzelner Fehlermeldungen. Der erweiterte Pakettest speichert und liest die drei Markdown-Dateien. Der Versionswechseltest unterstützt zusätzlich Beta 1 als Ausgangspunkt.

## Beta D2 · Prüfplan und lokale Fehlerentwürfe

Prüfplan und einzelne Fehlerentwürfe lassen sich als Markdown speichern. Der Benutzer entscheidet nach eigener Prüfung über eine Weitergabe an GitHub.

## Beta D2 · Prüfschritte und Entwurfsformat

Der Vergleich kann einen gemeinsamen Prüfplan und pro Problem einen Markdown-Entwurf erzeugen. Eigene Beobachtungen bleiben als auszufüllende Stellen gekennzeichnet.

## Beta D1 · Berichte auf zwei Rechnern vergleichen

Im Beta-Dialog lassen sich zwei Markdown-Berichte lokal vergleichen. Filter zeigen abweichende Bewertungen, Fehler und Blockaden. Der Vergleich verändert die eigene Liste nicht.

## Beta D1 · Zwischenstand zum Berichtsvergleich

Der lokale Vergleich erkennt Fehler, Blockaden und offene Prüfungen. Beide Seiten müssen denselben Punkt bestanden haben, damit er gemeinsam als bestanden zählt. Nur künstliche Berichte wurden getestet.

## Beta C · Interne Beta 0.9.0-beta.1

[Drei geprüfte Testpakete](https://github.com/umutlocke/NEXUS/actions/runs/51855668660) für Windows x64 und beide Mac-Architekturen verfügbar. Die [Anleitung](docs/beta/BETA.md) enthält den Einstieg für beide Tester. Vor einer öffentlichen Ausgabe fehlen die gemeinsame Praxiserprobung, die Live-Prüfung unter macOS und die Signierung für die Verteilung.

## Beta C · Wechsel von 0.8.2 auf die Beta

Der reproduzierbare Windows-Profiltest in `tests/beta-upgrade.mjs` vergleicht zwei echte Programmversionen mit künstlichen Daten. Der lokale Test bestand. Die vollständige Paketmatrix wird separat dokumentiert.

## Beta C · Paketkandidat 0.9.0-beta.1

Interner Paketkandidat mit dem lokalen Befehl `npm run test:beta`. GitHub Actions führt die beiden zusätzlichen Desktop-Tests ohne Modellaufrufe vor dem Paketbau aus. Die native Paketabnahme folgt.

## Beta B · Lokale Testliste für zwei Rechner

In der Fußzeile öffnet **Beta-Test** elf manuelle Prüfungen. Eine Vorschau zeigt den lokalen Markdown-Bericht vor dem Speichern. Die GitHub-Vorlage unterstützt die Gegenprobe durch den zweiten Tester.

## Beta B · Zwischenstand zum Testbericht

Der Testbericht hat ein überprüfbares Format. Die Fußzeile zeigt die tatsächliche App-Version. Die Testliste folgt.

## Beta A · Live-Abnahme unter Windows

Direktauftrag, Review, Stopp im laufenden Claude-Stream und Neustart unter Windows mit beiden echten Anbietern geprüft. Keine weiteren Modellaufrufe in den Standardtests.

## Beta A · Windows-Durchlauf und Fehlerbehandlung

Der lokale Beta-Test prüft zusätzlich die Fehleranzeige und den nächsten Auftrag nach einem Ausfall. Die Anleitung trennt den lokalen Durchlauf von der optionalen Live-Prüfung.

## Beta A · Zwischenstand zur Abbruchprüfung

Stopp wirkt bereits während der CLI-Prüfung. Zwei zusätzliche Regressionstests und ein lokaler Desktop-Durchlauf prüfen Abbruch und Wiederanlauf. Die Prüfung mit echten Konten ist separat.

## 0.8.2 · 8c

NEXUS baut jetzt DMGs für beide Mac-Architekturen. Build, 96 Tests, YAML-Prüfung und lokaler Windows-Pakettest bestanden. [GitHub Actions](https://github.com/umutlocke/NEXUS/actions/runs/51851793934) bestätigte Installation, Terminal und Neustart unter Windows x64, macOS arm64 und macOS x64. Die Übergabe enthält alle Zwischenstände für 7a bis 8c. Signierung für die Verteilung, Notarisierung und die Live-Abnahme stehen aus.

## 0.8.1 · 8b

Windows-Installer und Paketprüfung erstellen. Saubere Installation mit npm ci, npm ls, Build, 96 Tests, NSIS-Bau und npm run test:package bestanden. npm audit meldete anschließend null Treffer. Nicht signierter Testbuild mit Electron-Standardsymbol. Der lokale Test startete den gepackten Programmordner, der Installationsassistent wurde lokal nicht ausgeführt. 8c ergänzt macOS und die Paketprüfung in GitHub Actions.

## 0.8.0 · 8a

Vorschau entkoppeln und Stabilität prüfen. Build und 96 Tests bestanden. npm audit für Produktionsabhängigkeiten meldete keine bekannten Schwachstellen. Alle fünf Windows-Proben inklusive realer Terminal-Tabs bestanden. Die Lastmessung ist ein Einzelwert in einer In-Memory-Datenbank. 8b ergänzt das Windows-Paket.

## 0.7.2 · 7c

Freigegebene Quellen für Aufträge auswählen. Build, 93 Tests und Windows-Probe mit isoliertem Anbieter und Kurzfassung bestanden. Kein automatischer Wissensversand in Gruppenchats oder Boardläufen. Antworten können Inhalte der Quellen zitieren und bleiben im lokalen Verlauf. Phase 8 beginnt mit Stabilitäts-, Integrations- und Lastprüfungen.

## 0.7.1 · 7b

Querverweise, Wissensgraph und JSON-Austausch verbinden. Build und 89 Tests bestanden. Der Austausch umfasst höchstens 500 Einträge und 5 MiB. Alte Versionen bleiben lokal. 7c ergänzt explizite Kontextauswahl.

## 0.7.0 · 7a

Lokales Wissen versionieren und durchsuchen. Build, 87 Tests und Windows-Probe mit Neuladen, früherer Version und Archiv bestanden. Lokale Daten sind unverschlüsselt im Benutzerprofil. 7b verbindet Wissen, Verweise und Dateiaustausch.

## 0.6.3 · 6d

Zeitleiste und schreibgeschütztes Replay mit Export. Build, 84 Tests und Windows-Proben für Graph, Chat und Aufgabenboard bestanden. Der Datenvergleich vor und nach dem Replay war identisch. Windows-Abnahme mit Testdaten. Reale Modellaufrufe und macOS wurden in Phase 6 nicht getestet. Ältere Aufträge haben teils nur Textprotokolle. Phase 7 ergänzt abgeschirmte Wissensbereiche mit Quellen und Versionierung.

## 0.6.2 · 6c

Sieben Graphansichten und kombinierbare Filter ergänzen. Build, 82 Tests und Windows-Graphprobe inklusive Organisation, Tag und lokaler Nachbarschaft bestanden. Es gibt bislang einen lokalen Projektbereich. Wissensspeicher und Quellenversionen folgen in Phase 7. 6d ergänzt Zeitleiste und Replay.

## 0.6.1 · 6b

Interaktives Netzwerk mit WebGL darstellen. Build, 79 Tests und node tests/graph-ui.mjs unter Windows bestanden. Fixierungen gelten für die geöffnete Ansicht. Die Grafik benötigt WebGL. 6c ergänzt Filter und Fachansichten.

## 0.6.0 · 6a

Graphdaten aus lokalen Ereignissen ableiten. Build und 78 Tests bestanden. Alte Aufgabeneinträge ohne Profil-ID bleiben ohne Personenzuordnung. 6b ergänzt die interaktive Graphansicht.

## 0.5.5 · 5f

Aufgaben pausieren und vom Checkpoint fortsetzen. Build, 75 Tests sowie Board-, Chat- und Desktop-Test mit zwei PowerShell-Tabs unter Windows bestanden. Der unterbrochene Schritt kann erneut Kontingent verbrauchen. Die Abnahme mit echten Anbietern für Phase 5 und macOS bleibt offen. Phase 6 beginnt mit einer Graphansicht aus gespeicherten Ereignissen.

## 0.5.4 · 5e

Agentenergebnisse freigeben und Rückfragen klären. Build, 71 Tests und Windows-Boardtest mit Freigabe bestanden. Nur ausdrücklich markierte Rückfragen halten den Plan automatisch an. 5f ergänzt Checkpoints.

## 0.5.3 · 5d

Laufzeit und gemeldeten Verbrauch begrenzen. Build und 68 Tests einschließlich Zeitabbruch, fehlender Messung und Grenzwerten bestanden. Eine Antwort kann die Messgrenze überschreiten. Claude-USD sind CLI-Werte ohne Abrechnungsgarantie. 5e ergänzt Freigabe und Klärung.

## 0.5.2 · 5c

Voraussetzungen und unabhängiges Review prüfen. Build und 63 Tests bestanden. Das Review liefert Text, die Abnahme bleibt beim Menschen. 5d ergänzt Laufzeit und Verbrauch.

## 0.5.1 · 5b

Unteraufgaben passenden Profilen zuweisen. Build, 60 Tests und Windows-Boardtest bestanden. Regelbasierte Auswahl, keine semantische Zerlegung. Die Anbieter sind im Test simuliert. 5c ergänzt Abhängigkeiten und Review.

## 0.5.0 · 5a

Lokales Kanban-Board. Build, 57 Tests und node tests/board-ui.mjs unter Windows bestanden. Das Board ist lokal pro Installation. 5b ergänzt die Delegation.

## 0.4.3 · 4d

Automatische Aufgabenübergabe mit Abbruchgrenzen. Build und 55 Tests bestanden. Windows-Chat-Test mit verweigertem Versand und Live-Test Codex → Claude Code mit zufälliger Prüfkennung und Thread bestanden. Eine unterbrochene Kette erfordert einen neuen Benutzerauftrag. Für Prioritäten gibt es noch keinen übergreifenden Scheduler. Nächster Schritt ist Phase 5 mit Aufgabensteuerung und Checkpoints.

## 0.4.2 · 4c

Erwähnungen, Weitergabe und Threads. Build und 50 Tests bestanden, einschließlich Mehrfachnennung, Leerzeichen, Zielprüfung und Kontaktverbot. Die Weitergabe wird hier noch durch den Benutzer ausgelöst. 4d ergänzt automatische Übergaben mit festen Grenzen.

## 0.4.1 · 4b

Direkt- und Gruppenchats. Build und 47 Tests mit Testadaptern bestanden. Der isolierte Windows-Test erstellte Gruppen- und Direktchat, prüfte die Versandsperre und lud die Räume neu. Mitglieder sind nach Erstellung fest. 4c ergänzt Erwähnungen und Gesprächsfäden.

## 0.4.0 · 4a

Persistente Nachrichten und Zustellungen. Build und 43 Tests bestanden, einschließlich Neustart, Doppelversand, ungültiger Bezüge und Abbruch. Anhänge sind nur als Metadaten vorgesehen. 4b verbindet Direkt- und Gruppenchats mit der Oberfläche.

## 0.3.1 · Phase 3b · 25.12.2026

Modellkennungen pro Profil für Codex und Claude Code, Kopieren, Deaktivieren, Archivieren und Wiederherstellen. Organisationseinheiten können Untereinheiten und Positionen enthalten. Die Position regelt Online-Aufrufe, Reviews und Folgekontext mit einmaliger Freigabe, Erlaubnis oder Verbot. Ein gesperrtes Profil blockiert den Auftrag auch nach einer früheren Freigabe. Die Profilauswahl bleibt nach dem Schließen der Verwaltung erhalten.

39 automatisierte Tests bestanden. Keine Online-Modellanfrage in dieser Phase. Die Verfügbarkeit konkreter Modellkennungen bleibt kontenabhängig. Als Nächstes folgt die persistente Nachrichtenvermittlung.

## 0.3.0 · Phase 3a · 25.12.2026

Frei benennbare Positionen und Profile mit Anbieter und Rollenhinweisen angelegt. Profilwahl bei Direktaufträgen und pro Review-Schritt. Historische Besetzung bleibt nach Änderungen erhalten. Build, 30 Tests und Windows-Desktop-Test bestanden. Die Profilübergabe wurde mit einem Testadapter geprüft. Modellwahl und Archivierung sind offen.

## 0.2.2 · Phase 2b.3 · 25.12.2026

Einzelne Nachrichten für Folgefragen auswählen, Gesprächszweige speichern und zum Ursprung zurückkehren. 26 Tests und Live-Test im Direktmodus mit Neustart bestanden. Native CLI-Sitzungen werden nicht fortgesetzt. Als Nächstes folgen Positionen und Agentenprofile.

## GitHub-Anbindung · 25.12.2026

Projektverläufe zusammengeführt und das Vorgehen für künftige Phasen in AGENTS.md festgehalten. Nächster Schritt ist die kontrollierte Fortsetzung früherer Gespräche.

## 0.2.1 · Phase 2b.2 · 25.12.2026

Live-Vorschau für strukturierte CLI-Antworten, getrennt von dauerhaft gespeicherten Nachrichten. Erneutes Öffnen des ausgewählten Verlaufs leert die Ansicht nicht mehr. 21 Tests und erneuter Live-Review mit Neustart bestanden. Codex liefert je nach Ereignisfolge nur eine fertige Nachricht. Sitzungsfortsetzung folgt separat.

## 0.2.0 · Phase 2b.1 · 25.12.2026

Lokales Benutzerterminal mit mehreren Tabs und automatischer Größenanpassung. Zwei PowerShell-Sitzungen in Electron getestet. WSL, macOS und geteilte Bereiche bleiben offen. Anschließend folgt die Live-Anzeige der CLI-Antworten.

## Phase 2a · 25.12.2026

Windows-Liveprüfung mit beiden angemeldeten CLIs und Neustart bestanden. Separaten Test mit ausdrücklicher Kontingentfreigabe ergänzt. Windows-Schnellstart und PowerShell-Anleitung getrennt. Noch offen bleiben der Live-Abbruch und macOS. Als Nächstes folgt das Benutzerterminal.

## 0.1.0 · 25.12.2026

Electron-Desktop mit Direktauftrag und Review, Rollenwechsel, drei Vorlagen, Hell- und Dunkelmodus, einklappbarer Historie und lokalem SQLite-Speicher. Anbieterprüfung über native CLIs, begrenzte Textübergabe und Abbruch. Windows-Starter, Vitest-Suite und Desktop-Test ergänzt. Live-Review und macOS-Abnahme stehen aus.

## 2026-12-25 · Phase 0

Lokales Git-Repository, unveränderte Projektspezifikation, Architekturentscheidungen, Sicherheitsgrenzen, Abnahmekriterien und Entwicklungsplan angelegt.
