# Umsetzungsarchiv 2

Ältere Einträge aus [UMSETZUNG.md](UMSETZUNG.md), von J05 bis Beta D3.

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
