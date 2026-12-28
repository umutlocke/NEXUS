# Umsetzungsprotokoll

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

## Beta D2 · Prüfplan und lokale Fehlerentwürfe

Build, 112 Tests und Windows-Probe mit Testdaten bestanden. Bei aktivem Filter mit zwei Treffern enthielt der Plan auch die ausgeblendeten Punkte. Im Einzelentwurf fehlten andere Fehler, private Notizen und Dateinamen. Beide Inhalte entsprachen der Vorschau. Die Rückkehr behielt den Filter bei.

## Beta D2 · Prüfschritte und Entwurfsformat

Vier neue Tests prüfen die Zuordnung der Gegenprobe zu A und B, gemischte Fehler und Blockaden, identische Berichte und den vollständig bestandenen Fall. Der Einzelexport ist auf Fehler und Blockaden beschränkt. UI und Download folgen separat.

## Beta D1 · Berichte auf zwei Rechnern vergleichen

Build, 108 Tests und die Windows-Probe mit `node tests/beta-ui.mjs` bestanden. Im Test ersetzte eine ungültige Datei ein zuvor gültiges Ergebnis. Der Vergleich verschwand, ohne Dateiname oder Rohdaten anzuzeigen. Identische Eingaben, Filter und Versionskonflikte wurden ebenfalls geprüft. Keine echten Nutzerberichte verfügbar.

## Beta D1 · Zwischenstand zum Berichtsvergleich

Markdown-Exporte aus der ersten Beta werden als Daten mit festem Aufbau gelesen. Sechs Vergleichstests prüfen unter anderem alle 16 Kombinationen von Einzelurteilen, gesperrte Mischvergleiche und die Warnung bei identischen Berichten. Build und vollständiger Testlauf vor dem Commit. Die Oberfläche folgt im nächsten Schritt.

## Beta C · Interne Beta 0.9.0-beta.1

[GitHub Actions](https://github.com/umutlocke/NEXUS/actions/runs/51855668660) hat für 1816917 auf Windows x64 sowie macOS arm64 und x64 alle drei Jobs abgeschlossen. Je Job liefen Installation der Abhängigkeiten, Tests, Lasttest, beide Beta-Proben, Paketbau und Prüfung des installierten bzw. kopierten Programms. Die neue Paketprobe bestätigte nach einem Neustart auch die Bewertung und die Vorschau ohne Notizinhalt. Alle drei Archive wurden hochgeladen.

Lokal bestanden zusätzlich alle 102 Tests in 15 Dateien, die fünf Windows-Desktop-Proben einschließlich PowerShell und der Pakettest. Die vier echten Modellaufrufe gehören zum Windows-Entwicklungsstand 112cd4b. Weder die Pakettests noch der Versionswechsel riefen Modelle auf. Die individuellen Bewertungen der Tester bleiben offen.

## Beta C · Wechsel von 0.8.2 auf die Beta

Der lokale Pakettest unter Windows x64 bestand. Der zusätzliche Wechsel von der entpackten Version 0.8.2 auf 0.9.0-beta.1 erhielt eine Testposition samt Rechten, Profil, Chatraum, Aufgabenkarte und zwei Fassungen einer Notiz einschließlich Freigabe und Suchtreffer. Nach einem weiteren Neustart war auch die dritte Fassung vorhanden. Keine Aussage über die Aktualisierung einer bestehenden Installation oder macOS-Profile.

## Beta C · Paketkandidat 0.9.0-beta.1

Beide lokalen Windows-Betaproben und die YAML-Prüfung bestanden. Die neue Paketprobe vergleicht Version, System, Prozessorarchitektur und Startart mit dem erwarteten Build. Sie prüft nach dem Neustart den Teststatus, die Berichtsvorschau und die getrennte Notizsuche. Die drei gehosteten Läufe stehen noch aus.

## Beta B · Lokale Testliste für zwei Rechner

Build, 102 Tests und Windows-UI-Test bestanden. Die neue Testliste speichert pro Version, System, Architektur und Startart getrennt im lokalen Webspeicher. Die Prüfung deckte Neuladen, Escape, das Mindestfenster, einzelne Rücksetzungen, fehlerhaften Speicher und die Übereinstimmung von Markdown-Vorschau und Downloadinhalt ab. Der Test fing den Download vor dem Speichern ab. Eine Testnotiz erschien nicht im Bericht. Die Bewertungen beider Nutzer stehen aus.

## Beta B · Zwischenstand zum Testbericht

Elf feste Prüfpunkte mit vier möglichen Bewertungen. Das Markdown-Format nutzt nur System, Prozessorarchitektur, Version, Startart und definierte Bewertungen. Build und 102 Tests bestanden, einschließlich ungültiger Speicherinhalte und fremder Felder. Die Bedienoberfläche folgt im nächsten Schritt.

## Beta A · Live-Abnahme unter Windows

Auf Stand 112cd4b lief der Live-Test mit einem separaten Profil und vier freigegebenen Modellaufrufen. Codex beantwortete die Rechenaufgabe richtig. Beim Review bestätigte der Test die Reihenfolge und eine nicht leere Claude-Prüfung. Bei einer weiteren Claude-Anfrage erschien die Vorschau. Nach „Auftrag stoppen“ waren Auftrag und Vorschau inaktiv und nur die Benutzerfrage gespeichert. Nach dem Neustart blieben Zustände und Nachrichten unverändert. Die inhaltliche Qualität der Kritik und die Live-Abnahme auf macOS sind offen.

## Beta A · Windows-Durchlauf und Fehlerbehandlung

Build und 98 Tests bestanden. Unter Windows bestand auch der erweiterte Ablauf mit simuliertem Fehler und erneutem Auftrag. Beim Neustart waren alle fünf Zustände und Nachrichten unverändert. Die Kontoprüfung erkannte Codex 0.180.0 und Claude Code 2.1.332. Sie prüft keine Modellantworten. Live-Abnahme offen.

## Beta A · Zwischenstand zur Abbruchprüfung

Der Stopp erreicht nun auch die Versions- und Anmeldeprüfung vor einem Modellaufruf. Ein bereits abgebrochener Auftrag beendet die Prüfung vor dem nächsten Prozessstart. Build und 98 Tests bestanden. Der isolierte Windows-Durchlauf in Electron bestätigt Direktauftrag, Review, Stopp im Stream und Neustart. Die Modellantworten stammen aus einem Testadapter.

## 8c · 0.8.2 · DMG-Bau und plattformübergreifende Paketprüfung einrichten

Der Workflow NEXUS packages nutzt festgelegte Action-Commits mit lesendem Repository-Zugriff. Windows installiert das NSIS-Paket in einen temporären Pfad. macOS baut je Prozessorarchitektur eine DMG und prüft das kopierte Programm. Artefakte stehen nach erfolgreichem Job sieben Tage im Workflow bereit. Änderungen an Paketdateien auf main und manuelle Starts lösen die Jobs aus.

**Prüfung** Build, 96 Tests, YAML-Prüfung sowie lokaler Windows-x64-Pakettest mit SQLite-Neustart und PowerShell bestanden.

**Gehostete Prüfung** Im [GitHub-Lauf für 4fb13bf](https://github.com/umutlocke/NEXUS/actions/runs/51851793934) bestanden alle drei Jobs einschließlich Tests, Lasttest, Paketbau und Neustart.

| System | Installation und Prüfung | Artefakt |
|---|---|---|
| [Windows x64](https://github.com/umutlocke/NEXUS/actions/runs/51851793934/job/160306143511) | NSIS-Setup im temporären Zielverzeichnis ausgeführt | `NEXUS-win-x64` |
| [macOS Apple Silicon](https://github.com/umutlocke/NEXUS/actions/runs/51851793934/job/160306143592) | DMG geprüft, eingehängt und App herauskopiert | `NEXUS-mac-arm64` |
| [macOS Intel](https://github.com/umutlocke/NEXUS/actions/runs/51851793934/job/160306143201) | DMG geprüft, eingehängt und App herauskopiert | `NEXUS-mac-x64` |

Jeder Pakettest startete die gepackte Anwendung mit einem frischen Profil, prüfte die Trennung von Oberfläche und Node.js, speicherte eine Notiz und führte eine Berechnung im nativen Terminal aus. Nach dem Neustart war die Notiz in der Oberfläche und über die Volltextsuche auffindbar.

**Offen** Die Pakettests verwendeten keine echten Modellkonten. Für eine öffentliche Ausgabe fehlen die Anbieterabnahme, vertrauenswürdige Signaturen und die Apple-Notarisierung.

## 8b · 0.8.1 · Windows-Installer und Paketprüfung erstellen

electron-builder erzeugt einen benutzerbezogenen NSIS-Installer für Windows x64. Der Terminaldienst verwendet im Paket einen beschreibbaren Ordner im lokalen Profil. Die nativen PTY-Dateien liegen außerhalb des ASAR-Archivs. release ist vom Git-Index ausgeschlossen.

**Prüfung** Saubere Installation mit npm ci, npm ls, Build, 96 Tests, NSIS-Bau und npm run test:package bestanden. npm audit meldete anschließend null Treffer.

**Offen** Nicht signierter Testbuild mit Electron-Standardsymbol. Der lokale Test startete den gepackten Programmordner, der Installationsassistent wurde lokal nicht ausgeführt. 8c ergänzt macOS und die Paketprüfung in GitHub Actions.

## 8a · 0.8.0 · Vorschau entkoppeln und Stabilität prüfen

Ein separater IPC-Kanal transportiert vorläufigen Antworttext. Dadurch lösen Teilantworten keine erneute Datenbankabfrage für Graph und Board aus. Neue Wissenseinträge überspringen die unnötige Suche nach einer alten Indexzeile. Speicherfehler beim Start liefern einen Hinweis zum Sichern des Profilordners.

**Prüfung** Build und 96 Tests bestanden. npm audit für Produktionsabhängigkeiten meldete keine bekannten Schwachstellen. Alle fünf Windows-Proben inklusive realer Terminal-Tabs bestanden.

**Offen** Die Lastmessung ist ein Einzelwert in einer In-Memory-Datenbank. 8b ergänzt das Windows-Paket.

## 7c · 0.7.2 · Freigegebene Quellen für Aufträge auswählen

Für neue Direktaufträge und Reviews wählt der Benutzer bis zu acht Einträge mit maximal 24.000 Zeichen inklusive Metadaten. Die Auswahl ist auf einen Auftrag begrenzt. Der Hauptprozess prüft Profil, Position, Kontextrecht, Bereich und exakte Revision für jeden Teilnehmer. Folgefragen prüfen die vererbten Verweise erneut, ohne das Wissen erneut anzuhängen.

**Prüfung** Build, 93 Tests und Windows-Probe mit isoliertem Anbieter und Kurzfassung bestanden.

**Offen** Kein automatischer Wissensversand in Gruppenchats oder Boardläufen. Antworten können Inhalte der Quellen zitieren und bleiben im lokalen Verlauf. Phase 8 beginnt mit Stabilitäts-, Integrations- und Lastprüfungen.

## 7b · 0.7.1 · Querverweise, Wissensgraph und JSON-Austausch verbinden

Rückverweise werden aus den aktuellen Links ermittelt. Löschen bereinigt eingehende Links als neue Revision. Im Graphen erscheinen nur manuell markierte Titel und Tags sowie Verweise zwischen sichtbaren Einträgen. Der Export enthält aktuelle Fassungen und interne Links der Auswahl. Beim Import erhalten alle Kopien neue IDs. Profilgebundene Bereiche wechseln in Projektwissen.

**Prüfung** Build und 89 Tests bestanden.

**Offen** Der Austausch umfasst höchstens 500 Einträge und 5 MiB. Alte Versionen bleiben lokal. 7c ergänzt explizite Kontextauswahl.

## 7a · 0.7.0 · Lokales Wissen versionieren und durchsuchen

Neue Tabellen speichern Metadaten, Revisionen und einen FTS5-Index der aktuellen Fassungen. Die Bibliothek trennt Projekt, Agent, Position, Organisation, Präferenzen und Entscheidungen. Freigaben werden explizit nach Profil-ID vergeben. Bei Modellwechsel bleibt der Eintrag erhalten.

**Prüfung** Build, 87 Tests und Windows-Probe mit Neuladen, früherer Version und Archiv bestanden.

**Offen** Lokale Daten sind unverschlüsselt im Benutzerprofil. 7b verbindet Wissen, Verweise und Dateiaustausch.

## 6d · 0.6.3 · Zeitleiste und schreibgeschütztes Replay mit Export

Beim Öffnen der Zeitleiste wird die gefilterte Ereignisfolge chronologisch eingefroren. Die Wiedergabe zeichnet nur den bereits erreichten Teil und zeigt daneben Ereignisse oder die adressierten Chatbeiträge. Die Geschwindigkeit steuert den Abstand zwischen Schritten. Aktuelle Zustellstatus und undatierte Beziehungen bleiben außen vor. Mehrere Empfänger erzeugen mehrere Ansichten einer Nachricht. Exportiert werden die gefilterten Einträge als JSON, Markdown, HTML oder CSV.

**Prüfung** Build, 84 Tests und Windows-Proben für Graph, Chat und Aufgabenboard bestanden. Der Datenvergleich vor und nach dem Replay war identisch.

**Offen** Windows-Abnahme mit Testdaten. Reale Modellaufrufe und macOS wurden in Phase 6 nicht getestet. Ältere Aufträge haben teils nur Textprotokolle. Phase 7 ergänzt abgeschirmte Wissensbereiche mit Quellen und Versionierung.

## 6c · 0.6.2 · Sieben Graphansichten und kombinierbare Filter ergänzen

Global, Agenten, Organisation, Aufgaben, Wissen, Live und Lokal teilen dieselbe Datenbasis. Artefaktzeilen und explizite Hashtags auf Karten verbinden Dokumentverweise und Aufgaben. Zeitfilter zeigen nur datierte Beziehungen. Live umfasst fünf Minuten und laufende Zustellungen. Maximal 500 Knoten und 3.000 Kanten werden gleichzeitig gezeichnet, der Suchindex umfasst die vollständige gefilterte Auswahl.

**Prüfung** Build, 82 Tests und Windows-Graphprobe inklusive Organisation, Tag und lokaler Nachbarschaft bestanden.

**Offen** Es gibt bislang einen lokalen Projektbereich. Wissensspeicher und Quellenversionen folgen in Phase 7. 6d ergänzt Zeitleiste und Replay.

## 6b · 0.6.1 · Interaktives Netzwerk mit WebGL darstellen

Sigma 3 zeichnet die Graphology-Daten. ForceAtlas2 ordnet die Knoten an. Je Paar bündelt eine Kante beide Richtungen mit allen Einzelereignissen. Stärke und Größe spiegeln Verbindungszahl und Aktivität wider. Neue Nachrichten lösen gerichtete Impulse aus.

**Prüfung** Build, 79 Tests und node tests/graph-ui.mjs unter Windows bestanden.

**Offen** Fixierungen gelten für die geöffnete Ansicht. Die Grafik benötigt WebGL. 6c ergänzt Filter und Fachansichten.

## 6a · 0.6.0 · Graphdaten aus lokalen Ereignissen ableiten

Die lesende Graphabfrage trennt aktuelle Zuordnungen von datierten Ereignissen. Sie verbindet gespeicherte Adressaten, Direktaufträge, Reviewstarts, Aufgaben und Entscheidungen über IDs. Neue Aufgabeneinträge enthalten Status, Titel, Zähler und bei Agentenschritten das beteiligte Profil. Für frühere Reviews ohne Startzeit dient eine vorliegende Antwort als Beleg und der Entwurfszeitpunkt als Näherung.

**Prüfung** Build und 78 Tests bestanden.

**Offen** Alte Aufgabeneinträge ohne Profil-ID bleiben ohne Personenzuordnung. 6b ergänzt die interaktive Graphansicht.

## 5f · 0.5.5 · Aufgaben pausieren und vom Checkpoint fortsetzen

Jeder Schritt speichert die bisherige Ausgabe, Besetzung und Zähler in SQLite. Pausieren und reguläres Schließen beenden den aktiven Aufruf. Ein verwaister Checkpoint wird beim Öffnen als pausiert markiert. Bei unklarem Prozessende zählt die Zeit bis zum nächsten Öffnen vorsorglich mit, Token und USD bleiben unbekannt. Die Fortsetzung überspringt gespeicherte Antworten.

**Prüfung** Build, 75 Tests sowie Board-, Chat- und Desktop-Test mit zwei PowerShell-Tabs unter Windows bestanden.

**Offen** Der unterbrochene Schritt kann erneut Kontingent verbrauchen. Die Abnahme mit echten Anbietern für Phase 5 und macOS bleibt offen. Phase 6 beginnt mit einer Graphansicht aus gespeicherten Ereignissen.

## 5e · 0.5.4 · Agentenergebnisse freigeben und Rückfragen klären

Jeder Lauf setzt Kriterien voraus. Beginnt eine Antwort mit `KLÄRUNG:`, hält die Verarbeitung an. Ein eigener Entscheidungskanal prüft Version, Vollständigkeit und Bestätigung. Entscheidung und Begründung erscheinen im Verlauf.

**Prüfung** Build, 71 Tests und Windows-Boardtest mit Freigabe bestanden.

**Offen** Nur ausdrücklich markierte Rückfragen halten den Plan automatisch an. 5f ergänzt Checkpoints.

## 5d · 0.5.3 · Laufzeit und gemeldeten Verbrauch begrenzen

Je Lauf gelten standardmäßig neun Aufrufe, 600 Sekunden und ein Prozess gleichzeitig. Zeitablauf bricht das Signal ab. Token und USD werden zwischen Schritten verglichen. Codex meldet Eingabe inklusive Cache, bei Claude zählen zusätzlich Cache-Lese- und Schreibwerte.

**Prüfung** Build und 68 Tests einschließlich Zeitabbruch, fehlender Messung und Grenzwerten bestanden.

**Offen** Eine Antwort kann die Messgrenze überschreiten. Claude-USD sind CLI-Werte ohne Abrechnungsgarantie. 5e ergänzt Freigabe und Klärung.

## 5c · 0.5.2 · Voraussetzungen und unabhängiges Review prüfen

Vor Start und Abschluss durchsucht der Hauptprozess alle Voraussetzungen. Zyklen werden schon beim Speichern abgewiesen. Ein optionales separates Prüfprofil erhält die Beiträge zusammen bis 48.000 JSON-Zeichen. Geänderte Inhalte entwerten die Prüfung.

**Prüfung** Build und 63 Tests bestanden.

**Offen** Das Review liefert Text, die Abnahme bleibt beim Menschen. 5d ergänzt Laufzeit und Verbrauch.

## 5b · 0.5.1 · Unteraufgaben passenden Profilen zuweisen

Die lokale Planung zerlegt die Liste zeilenweise und vergleicht Wörter mit Profilnamen, Positionen und Rollenhinweisen. Eine manuelle Auswahl hat Vorrang. Der Runner verarbeitet bis zu acht Schritte seriell und protokolliert Teilantworten.

**Prüfung** Build, 60 Tests und Windows-Boardtest bestanden.

**Offen** Regelbasierte Auswahl, keine semantische Zerlegung. Die Anbieter sind im Test simuliert. 5c ergänzt Abhängigkeiten und Review.

## 5a · 0.5.0 · Lokales Kanban-Board

Neun Zustände erscheinen in fünf Spalten. SQLite speichert Felder und Ereignisse je Karte mit Versionsprüfung. Der Abschluss verlangt Ergebnis, Kriterien und Bestätigung. Chat und Artefakte sind Verweise.

**Prüfung** Build, 57 Tests und node tests/board-ui.mjs unter Windows bestanden.

**Offen** Das Board ist lokal pro Installation. 5b ergänzt die Delegation.

## Phase 4 · Abnahme unter Windows

Abschließend bestanden der Build, alle 55 automatisierten Tests, der isolierte Chat-Test sowie der allgemeine Desktop-Test mit Profilverwaltung und zwei PowerShell-Sitzungen. Die bekannten Build-Hinweise zu Lucide blieben bestehen.

Die vier Teilphasen haben getrennte Prüfpunkte in [HANDOVER.md](HANDOVER.md). Die erste Live-Prüfung wurde vom Testfenster zu früh beendet. Die Wiederholung bestätigte beide CLI-Antworten und den Thread. Der Test verbrauchte Kontingent der angemeldeten Konten. Das Vorschaubild stammt aus dem separaten Testprofil. Es enthält keine echten Nutzerverläufe. macOS, automatische Wiederaufnahme, Dateiübertragung, Abstimmungen und eine rechnerübergreifende Synchronisation wurden in diesen vier Schritten nicht umgesetzt oder abgenommen.

## 4d · 0.4.3 · Automatische Aufgabenübergabe mit Abbruchgrenzen

Die Auswahl vor dem Start bestimmt die Reihenfolge. Die erste Zustellung und der feste Plan werden zusammen gespeichert. Jede weitere Zustellung entsteht in derselben Transaktion wie das vorherige Ergebnis. Der nächste Empfänger erhält Nutzerauftrag, optionales Zitat und genau das letzte Ergebnis. Keine Rekursion über Antworten.

**Prüfung** Build und 55 Tests bestanden. Windows-Chat-Test mit verweigertem Versand und Live-Test Codex → Claude Code mit zufälliger Prüfkennung und Thread bestanden.

**Offen** Eine unterbrochene Kette erfordert einen neuen Benutzerauftrag. Für Prioritäten gibt es noch keinen übergreifenden Scheduler. Nächster Schritt ist Phase 5 mit Aufgabensteuerung und Checkpoints.

## 4c · 0.4.2 · Erwähnungen, Weitergabe und Threads

Die Oberfläche und der Hauptprozess lösen dieselben Erwähnungen gegen die Raumliste auf. Der Hauptprozess vergleicht die Zielmenge mit den übergebenen IDs. Antworten bilden einen Baum über die ID der zitierten Nachricht. Ausgewählte Agentenantworten werden aus der Datenbank geladen und im Folgeauftrag mit Herkunft gekennzeichnet.

**Prüfung** Build und 50 Tests bestanden, einschließlich Mehrfachnennung, Leerzeichen, Zielprüfung und Kontaktverbot.

**Offen** Die Weitergabe wird hier noch durch den Benutzer ausgelöst. 4d ergänzt automatische Übergaben mit festen Grenzen.

## 4b · 0.4.1 · Direkt- und Gruppenchats

Ein Raum bindet bis zu acht Profil-IDs mit Namen, Position und Anbieter. Die Zustellung erfolgt nacheinander. Nur ein explizites Antwortzitat wird mitgesendet. Chat und bisherige Aufträge teilen die laufende Ausführungssperre und den Stopp.

**Prüfung** Build und 47 Tests mit Testadaptern bestanden. Der isolierte Windows-Test erstellte Gruppen- und Direktchat, prüfte die Versandsperre und lud die Räume neu.

**Offen** Mitglieder sind nach Erstellung fest. 4c ergänzt Erwähnungen und Gesprächsfäden.

## 4a · 0.4.0 · Persistente Nachrichten und Zustellungen

MessageBus speichert Räume, Mitglieder, Nachrichten und Zustellstatus in SQLite. Pro Nachricht und Empfänger ist eine Zustellung zulässig. Eine lokale Transaktion verbindet Antwort und Abschluss. Nachricht und Aufgabe haben IDs, Priorität und Verweise. Das Projekt ist vorerst der lokale Arbeitsbereich.

**Prüfung** Build und 43 Tests bestanden, einschließlich Neustart, Doppelversand, ungültiger Bezüge und Abbruch.

**Offen** Anhänge sind nur als Metadaten vorgesehen. 4b verbindet Direkt- und Gruppenchats mit der Oberfläche.

## Phase 3b · Profile, Organisation und Rechte in 0.3.1

**Umsetzung** Vier Bereiche in der Agentenverwaltung trennen Profile, Positionsrechte, Organisation und Archiv. Die Hierarchie erlaubt mehrere Wurzeln und verhindert Kreisbezüge. Beim Duplizieren übernimmt ein neues, inaktives Profil die gespeicherten Angaben. Wiederhergestellte Profile bleiben ebenfalls inaktiv. Eine bestehende Auswahl wird bei Deaktivierung gesperrt, bis der Benutzer eine gültige Auswahl trifft.

**Modellwahl** Die Anwendung übergibt die Kennung bei beiden CLIs mit --model. Bei leerem Feld bleibt die CLI-Voreinstellung erhalten. Die Oberfläche zeigt eigene gespeicherte Kennungen und für Claude Code zusätzlich Aliasvorschläge. Die CLI-Hilfe wurde lokal geprüft. NEXUS fragt keine kontospezifische Modellliste ab und führt keinen automatischen Ersatzaufruf aus.

**Berechtigungen** Der Hauptprozess prüft den aktuellen Status und die Positionsrechte für alle gewählten Profile vor der ersten Anfrage. Bei einem Verbot entfällt der gesamte Auftrag. Eine ausstehende Genehmigung gilt einmalig. Die Richtlinie eines früheren Auftrags kann eine aktuelle Sperre nicht aufheben. Das gilt auch bei Folgefragen. Die lokale Datenbank wird beim Öffnen erweitert. Profile aus 0.3.0 verwenden zunächst den CLI-Standard und die Stufe „Vorher fragen“.

**Tests** TypeScript und Vite erfolgreich mit den bekannten Lucide-Hinweisen. 39 von 39 Tests bestanden. Neun neue Tests prüfen die wiederholte Migration einer Beispieldatenbank aus 0.3.0, Hierarchiefehler, Profilkopien, Archivstatus, Rechteänderungen, Review-Sperren, Einmalfreigabe, Modellübergabe und ungültige Eingaben. Freigabeentscheidungen und die Weitergabe von Modellkennungen an die Adapter wurden automatisiert mit Testfunktionen geprüft. Die CLI-Hilfe wurde für beide Anbieter mit Modellargument aufgerufen.

**Windows-Desktop** Playwright hat in einem separaten Profil eine Einheit und eine Position angelegt, ein Profil kopiert, aktiviert, deaktiviert, archiviert und wiederhergestellt. Geprüft wurden außerdem die Sperre eines verbotenen Reviews, die erneute Auswahl nach Neuladen und die Sperre eines inzwischen deaktivierten Profils. Beim erweiterten Test war der Text „Agenten verwalten“ zunächst mehrdeutig. Nach Präzisierung auf den Button lief der gesamte Test inklusive beider PowerShell-Tabs erfolgreich durch.

**Grenzen** Keine kosten- oder kontingentpflichtigen Modellanfragen in dieser Phase. Native Freigabedialoge wurden nicht manuell bestätigt. Die Modellverfügbarkeit und macOS sind offen. Die drei Rechte betreffen die vorhandenen Textabläufe. Datei-, Git- und Werkzeugrechte für autonome Agenten sind noch nicht umgesetzt. Als Nächstes ist Phase 4a vorgesehen.

**Geprüfte Schnittstellen** [Codex CLI](https://developers.openai.com/codex/cli/reference/) · [Claude Code CLI](https://code.claude.com/docs/en/cli-reference) · [Electron-Dialog](https://www.electronjs.org/docs/latest/api/dialog) · [SQLite-Migration](https://www.sqlite.org/lang_altertable.html)

## Phase 3a · Positionen und Agentenprofile in 0.3.0

**Umsetzung** Über die Seitenleiste lassen sich Positionen und Profile anlegen und bearbeiten. Agenten können eine Position wechseln oder ohne Position gespeichert werden. Bei einem neuen Auftrag lassen sich verfügbare Profile je Anbieter wählen. Die Rolleneingabe ist auf 2.000 Zeichen beschränkt. Sie gilt ausschließlich für den jeweiligen Aufruf. Neue Profile und Änderungen wirken sich erst bei neuen Aufträgen aus. Folgefragen behalten das gespeicherte Originalprofil.

**Prüfprotokoll** TypeScript und Vite erfolgreich mit den bekannten Lucide-Hinweisen. 30 von 30 Tests bestanden. Vier zusätzliche Tests prüfen getrennte Hinweise, historische Namen nach Umbesetzung und Datenbank-Neustart, ungültige Zuordnungen mit Rollback und die Eingabeprüfung. Im separaten Windows-Profil über die Oberfläche eine Position sowie ein Profil erstellt, ausgewählt und nach Neuladen erneut ausgewählt. Anschließend wurden die beiden PowerShell-Tabs und die Navigation erfolgreich geprüft. Die Rollenübergabe an Modellprozesse wurde mit Testadapter geprüft. Es gab in dieser Teilphase keinen zusätzlichen Online-Auftrag.

**Grenzen und nächster Schritt** Der Review nutzt weiterhin zwei verschiedene Provider. Die Auswahl eines konkreten Modells, Deaktivierung, Archivierung, feinere Berechtigungen und Organisationseinheiten sind offen. Die letzte echte Online-Abnahme war die Folgefrage in 0.2.2. Die macOS-Abnahme steht aus.

## Phase 2b.3 · Gesprächsfortsetzung in 0.2.2

**Umsetzung** Abgeschlossene Direktaufträge und Reviews können über eine leere Vorauswahl fortgesetzt werden. Der Benutzer bestimmt die Nachrichten, die der nächste Aufruf erhält. Jede Folgefrage bekommt einen eigenen Verlaufseintrag mit Rücksprung zum Ursprung. Es gibt keine automatische Übernahme von Vorfahren. Das Limit für ausgewählte Nachrichten beträgt 48.000 Zeichen zusätzlich zur Frage mit maximal 12.000 Zeichen.

**Abnahme unter Windows** Build und 26 Tests bestanden. Fünf neue Tests prüfen unter anderem die Übermittlung an beide Review-Schritte, das Zurückweisen manipulierter Anfragen, den Ausschluss anderer Zweige und das Wiederöffnen einer SQLite-Datei. Der separate Live-Test im isolierten Profil hat über Codex im Direktmodus 13 × 17 berechnen lassen. Nur die Antwort 221 wurde für die Frage nach dem Ergebnis plus 18 ausgewählt. Die Antwort war 239. Nach einem Neustart führte der Rücksprung zum unveränderten ersten Auftrag.

**Wiederholung** Nach dem Build optional `node tests/continue.mjs --use-quota` ausführen. Der Test verbraucht für zwei kurze Anfragen Codex-Kontingent. Die regulären Tests verwenden keine Modelle. Die Fortsetzung im Review wurde mit Testadapter geprüft.

**Offen** Der Verlauf ist lokal. Eine native Wiederaufnahme der internen CLI-Sitzung, die Erkennung von Kontowechseln, der Live-Abbruch und macOS sind nicht abgenommen. Weiter geht es mit frei benennbaren Positionen und getrennten Agentenprofilen.

## GitHub-Anbindung · 25.12.2026

Das Projekt verwendet [umutlocke/NEXUS](https://github.com/umutlocke/NEXUS) als origin. Der eigenständige Start-Commit auf GitHub und die sechs lokalen Commits wurden zusammengeführt. Beide README-Inhalte sind berücksichtigt. Build und alle 21 Tests bestanden vor dem Merge-Commit. Nach jeder abgeschlossenen Phase gehören Dokumentation, Build, Tests, Commit, Push und der Abgleich der Commit-ID zum Ablauf. Lokale Datenbanken, Abhängigkeiten und Build-Ausgaben bleiben außerhalb von Git.

## Phase 2b.2 · Live-Vorschau · 25.12.2026

**Stand 0.2.1** Die Windows-App unterstützt einen direkten Textauftrag oder einen zweistufigen Review und davon unabhängige Benutzerterminals. Beide Anbieter sind auf dem Testrechner angemeldet. Für den vorbereiteten Projektordner genügt der Windows-Starter. Weiter unten stehen die früheren Entwicklungsschritte in zeitlich absteigender Reihenfolge.

**Übertragung** Claude Code liefert mit stream-json und aktivierten Teilnachrichten fortlaufende Textfragmente. Codex liefert mit exec --json Nachrichtenereignisse. Falls die CLI ausschließlich das fertige Nachrichtenereignis liefert, erscheint bei Codex keine längere Vorschau. Die Vorschau ist auf 48.000 Zeichen begrenzt. Sie verschwindet nach Abbruch, Fehler oder Abschluss. Der Verlauf enthält die endgültigen Antworten.

**Prüfung** Build erfolgreich mit den bekannten Lucide-Hinweisen. 21 von 21 automatisierten Tests bestanden. Darunter sind fragmentierte Daten, Filterung, Größenlimit und Abbruch ohne Speichern des Teiltexts. Der zweite Windows-Livetest mit der Rechenaufgabe hat eine sichtbare Vorschau im Review beobachtet. Nach dem Abschluss war keine Vorschau mehr vorhanden. Nach Neustart stimmten alle drei fertigen Nachrichten überein. Beide Liveprüfungen nutzten die angemeldeten Konten, keine ersatzweise API. Die verbrauchten Kontingente wurden nicht gemessen.

**Nächster Schritt** Sitzungsfortsetzung mit expliziter Kontextauswahl und Tests gegen unbeabsichtigte Übergabe an andere Konten. Noch offen sind die macOS-Abnahme, der Abbruch realer Modellprozesse und die weiteren Funktionen der Roadmap.

**Referenzen** [Claude Code im Programmbetrieb](https://code.claude.com/docs/en/headless) · [Codex im nichtinteraktiven Modus](https://developers.openai.com/codex/noninteractive/)

## Phase 2b.1 · Lokale Terminal-Tabs

**Umsetzung** node-pty für lokale Prozesse, xterm.js mit FitAddon für Anzeige und Größenanpassung. Maximal sechs Tabs mit je 5.000 Zeilen Scrollback, Start im Projektordner, Exitcode und gezieltes Beenden. Erkannt werden an den vorgesehenen Installationsorten PowerShell 7, Windows PowerShell, CMD und Git Bash bzw. Zsh und Bash. Die App startet ohne Benutzerterminal.

**Abnahme** Im Electron-Test zwei Windows-PowerShell-Sitzungen geöffnet, die Ausgabe der Multiplikation 349 × 613 im Terminal geprüft, zum Auftrag und zurück gewechselt, im zweiten Tab Exitcode 37 geprüft und beide Tabs geschlossen. Die Terminaltests verwenden ein eigenes Profil und keine Modellkontingente. Zusätzliche Tests prüfen Eingabegrenzen, ungültige Sitzungen und die Shell-Auswahl.

**Grenzen** Weitere Shells, WSL, geteilte Bereiche, frei wählbare Verzeichnisse, Suche, Wiederaufnahme und macOS sind noch nicht abgenommen oder fehlen. Nächster Schritt ist die Live-Anzeige der Anbieterantworten.

**Referenzen** [node-pty](https://github.com/microsoft/node-pty) · [xterm.js](https://xtermjs.org/docs/api/terminal/classes/terminal/) · [Add-ons](https://xtermjs.org/docs/guides/using-addons/) · [Sicherheit](https://xtermjs.org/docs/guides/security/)

## Phase 2a · Windows-Liveprüfung am 25.12.2026

**Ergebnis** Beide lokalen Anmeldungen erkannt. Im separaten Electron-Profil hat der Test die Aufgabe „13 mal 17“ über die Oberfläche gestartet. Codex lieferte 221. Claude Code lieferte eine nicht leere Review-Antwort. Die Anwendung meldete den Auftrag als abgeschlossen. Der Test hat nach einem vollständigen Neustart alle drei Nachrichten mit ihrem ursprünglichen Wortlaut verglichen. Der Text der Kritik wurde nicht inhaltlich bewertet.

**Wiederholen** Nach `npm run build` bei Bedarf ausdrücklich `node tests/live.mjs --use-quota` starten. Dies sendet die feste Testfrage an beide Anbieter und den Entwurf an Claude Code. Es verbraucht Kontingent. Der Test ist vom normalen Testlauf getrennt. Das temporäre Profil enthält ausschließlich den Testverlauf.

**Abgrenzung** Der frühere Hinweis auf die ausstehende Claude-Anmeldung beschreibt den ersten Entwicklungsstand. Die Abnahme gilt für die Richtung Codex → Claude Code unter Windows. Stopp bei echten Anbietern, umgekehrte Richtung und macOS sind offen. Nächster Schritt ist ein getrenntes Benutzerterminal.

## Phase 0 · 25.12.2026

**Entscheidung** Erst einen reproduzierbaren Weg vom Auftrag zum Review bauen. Oberfläche und Historie sollen auch bei fehlenden CLI-Anmeldungen benutzbar bleiben. Ein einzelner lokaler Arbeitsbereich genügt für diese Abnahme.

**Umgebung** Windows, Node 26.15.1, npm 11.21.3, Codex CLI 0.180.0-alpha.5.1 und Claude Code 2.1.332. Lokale Hilfe und Anmeldestatus geprüft. Claude liegt im persönlichen .local/bin-Verzeichnis außerhalb des PATH. In der Prüfumgebung meldet Codex ChatGPT, Claude keine Anmeldung.

**Offene Risiken** Versionsabhängige CLI-Optionen, Authentifizierung außerhalb der Entwicklungsumgebung, Prozessabbruch unter Windows, Verhalten bei fehlender Internetverbindung und macOS-Kompatibilität. Noch kein Live-Nachweis für die Übergabe.

## Phasen 1 und 2a · Erster lauffähiger Stand

Der Stand umfasst Teile beider Phasen. Der Desktop startet lokal, prüft die Anmeldungen und lässt nur Aufträge mit passender Anmeldung zu. Eine positive Anzeige bestätigt den lokalen Kontotyp. Netzwerk und verfügbare Kontingente werden erst bei einer Anfrage relevant.

### Erster Auftrag

1. Im vorbereiteten Ordner unter Windows **NEXUS.cmd** starten. Bei frischem Checkout zuerst die [Installation](../../README.md) durchführen. Electron lädt beim ersten Start ggf. seine Binärdatei.
2. Für einen einzelnen Anbieter **Direkt** wählen. Über **Anbieter wechseln** das gewünschte Konto auswählen. Einen kurzen, unkritischen Testauftrag eingeben, etwa „Nenne drei Kriterien für eine gute technische Dokumentation“. Mit **Senden** oder Strg+Enter absenden.
3. Für **Review** beide Konten in den offiziellen CLIs anmelden. Falls Claude Code eine neue Anmeldung benötigt, auf diesem Rechner in PowerShell ausführen und dem Anmeldedialog folgen.

```powershell
& "$HOME\.local\bin\claude.exe" auth login
& "$HOME\.local\bin\claude.exe" auth status
```

4. In NEXUS **Verbindungen prüfen** wählen. Erwartet werden ChatGPT und Claude.ai. **Rollen tauschen** ändert die Richtung der Übergabe. Beim Start geht der Text über das Internet an beide Anbieter. Die Prüfung erhält zusätzlich die erste Antwort. Es können Kontingente verbraucht werden.
5. Zur Abnahme überprüfen, ob der Verlauf Auftrag, Entwurf und konkrete Kritik in dieser Reihenfolge enthält. Danach die App schließen, erneut öffnen und den Auftrag aus dem Verlauf laden. Beim Öffnen darf keine neue Modellanfrage entstehen.
6. Einen separaten Auftrag während des Entwurfs mit **Alle stoppen** abbrechen. Der zweite Aufruf darf nicht starten.

### Betrieb und Fehlerdiagnose

- Die Anwendung sucht native Programme in ~/.local/bin und PATH, auf macOS zusätzlich in /opt/homebrew/bin und /usr/local/bin. Unter Windows prüft sie zuletzt das installierte Codex-App-Paket. Bei Bedarf vor dem Start NEXUS_CODEX oder NEXUS_CLAUDE auf einen absoluten, vertrauenswürdigen Programmpfad setzen. Windows-Shellskripte sind keine unterstützten CLI-Programme.
- Bei „Kontotyp prüfen“ die CLI-Anmeldung kontrollieren. API-Schlüssel und unbekannte Authentifizierungsarten werden für diesen Ablauf abgelehnt. Keine automatische Ersatzanfrage. Bei einem Fehler bleiben bereits abgeschlossene Antworten erhalten.
- Maximal ein laufender Auftrag, zwei aufeinanderfolgende CLI-Modellprozesse, 180 Sekunden pro Modellprozess, 12.000 Zeichen Eingabe und 48.000 Zeichen je Antwort. Die Anzahl interner Modellschritte der jeweiligen CLI ist damit nicht gemessen. Keine feste Kostenobergrenze.
- Die Datei nexus.sqlite liegt im Electron-Benutzerverzeichnis, normalerweise unter %APPDATA%/nexus oder ~/Library/Application Support/nexus. Die Sicherung bei geschlossener App erstellen. Ein neuer Auftrag übernimmt keinen früheren Gesprächskontext.

### Wo liegt was?

| Datei | Aufgabe |
|---|---|
| core/main.ts und core/preload.ts | Fenster, isolierte Brücke, IPC-Prüfung und Lebenszyklus |
| shared/api.ts | Typen und Eingabeschema |
| core/cli-location.ts | Programmsuche einschließlich Codex-App aus dem Microsoft Store |
| core/cli-contract.ts | CLI-Argumente, Prüfung der benötigten Optionen und Einordnung von Fehlern |
| core/providers.ts | Kontoprüfung, Prozessstart, Zeitlimit und Antwortauswertung |
| core/harness.ts | Reihenfolge, Übergabe und Stopp |
| core/history.ts | SQLite, Transaktion beim Start und Wiederherstellung |
| ui/app.tsx und ui/style.css | Auftragsansicht, Verlauf und Darstellung |

### Prüfprotokoll · Windows

| Prüfung | Ergebnis |
|---|---|
| npm run build | TypeScript und Vite erfolgreich. Zwei Hinweise zu „use client“ aus Lucide beim lokalen Client-Build |
| npm test | 13 von 13 bestanden. Im ersten Durchlauf verursachte mehrfaches Schließen einer Testdatenbank fünf Fehler. Schließen ist jetzt wiederholbar |
| npm run smoke | Build und anschließendes node tests/smoke.mjs erfolgreich. Isoliertes Electron-Fenster, ungültige IPC-Eingabe, CLI-Status, Modi, Anbieterauswahl, Vorlage, Seitenleiste und Theme geprüft |
| npm audit | Keine bekannten Schwachstellen gemeldet zum Prüfzeitpunkt |
| Reale KI-Antworten | Keine Modellanfrage ausgelöst. Übergabe mit Testadapter, Antwortparser mit Testdaten geprüft. Stopp und Zeitlimit mit echten lokalen Node-Testprozessen geprüft |

### Nächste Abnahme

Mit angemeldeten Konten die Schritte 2 bis 6 durchführen. Anschließend den Prozessbaumabbruch mit realen CLI-Unterprozessen und den macOS-Start prüfen. Der Windows-Starter selbst wurde nicht separat per Doppelklick getestet. Streaming, Terminal, frei konfigurierbare Organisation, Graph, Pause und Fortsetzen, vollständige Rechteverwaltung und Installer bleiben offen.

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
