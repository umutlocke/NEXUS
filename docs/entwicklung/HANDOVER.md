# Übergabe für die gemeinsame Entwicklung

## N01 · Aufträge ohne Profil bestätigen

Basis 5b40ceb. Umut hat für S3 der [Freigabematrix](../reviews/FREIGABEMATRIX.md) die Nachfrage vor dem Start gewählt. S1 bis S3 sind damit umgesetzt. Neue Tests mit `History.begin` oder `Harness` ohne Profil müssen eine Zustimmung übergeben, Oberflächentests den nativen Dialog ersetzen. Als Nächstes stehen ein Paketlauf auf macOS und die Live-Abnahme A02 an.

## N01 · Lesezugriff von Codex sperren

Basis d89af87. S2 der [Freigabematrix](../reviews/FREIGABEMATRIX.md) ist umgesetzt. Auf dem Mac `npm run test:codex-tools` ausführen, dort könnte die Shell ohne Sperre lesen. Bei A02 prüfen, ob echte Modelle mit den abgeschalteten Werkzeugen normal antworten. Entfernt eine künftige Codex-Version einen der drei Funktionsnamen, meldet NEXUS „Dateisperre nicht verfügbar“. Dann core/cli-contract.ts anpassen.

## N01 · Delegationsrecht durchsetzen

Basis 4a128b5. S1 der [Freigabematrix](../reviews/FREIGABEMATRIX.md) ist umgesetzt. Der frühere Befund war beim Board zu streng: Ohne Prüfprofil tauschen die Profile keine Beiträge aus. Wer eine neue Agentenfunktion ergänzt, baut die Prüfung des zugehörigen Rechts ein und entfernt es aus `unusedRights` in shared/api.ts. Beide Entwickler müssen in ihren Profilen das Delegationsrecht setzen, wenn sie automatische Übergaben nutzen.

## N01 · CLI-Version prüfen und Fehlerursachen anzeigen

Basis 340616d. Q3 der [Freigabematrix](../reviews/FREIGABEMATRIX.md) ist umgesetzt. Neue CLI-Argumente nur in core/cli-contract.ts ergänzen, dann prüft NEXUS sie automatisch mit. Unbekannte Fehler zeigen weiter den Exitcode und einen allgemeinen Hinweis. Bei der Live-Abnahme A02 echte Fehlermeldungen mit der Einordnung vergleichen.

## N01 · Codex aus dem Microsoft Store finden

Basis f54082e. Die vier Programm- und Teständerungen lagen bereits nicht committet im gemeinsamen Ordner und wurden unverändert übernommen. Ergänzt wurden Tests und Dokumentation. Grenze: Scheitert die Paketabfrage oder dauert sie über sechs Sekunden, erscheint „CLI fehlt“.

## N01 · Freigabematrix

Basis 7736f94, Branch `claude/n01-freigabematrix`. Nur Dokumentation und tests/smoke.mjs geändert. Die [Freigabematrix](../reviews/FREIGABEMATRIX.md) empfiehlt noch keine Freigabe. Vorrang haben die Durchsetzung der Rechte, ein Paketlauf für den aktuellen Stand auf macOS und die Live-Abnahme A02. `smoke` wählt die Position jetzt über ihre Beschriftung und besteht wieder. Die Korrektur gelangt erst mit diesem Branch nach main. Die Verantwortlichen entscheiden über Aufträge ohne Profil und die Bedeutung von „gleichzeitig sichtbar“. J06 und T4 blieben unberührt.

## T4b · Linux-Paket und HTTPS für einen Hostinger-VPS vorbereiten

Basis a3cfe0c. Umut hat die Vorbereitung eines eigenen Servers ohne Buchung gewählt. Hostinger ist der wahrscheinliche Anbieter. [Paketbau und Betrieb](../../deploy/team/README.md) für neuen Ubuntu-x64-VPS. Die Linux-Probe lief als unprivilegierter Benutzer in WSL. Der direkte Login des Systemkontos war gesperrt. Mit runuser ließ sich die Probe ohne Änderung des Kontos ausführen. Windows-Build, 237 Tests und collab-ui bestanden. Keine Konten angelegt, keine externe Freigabe und keine Buchung. Nächster Schritt nach Bereitstellung ist T4c mit echtem DNS, Zertifikat, externem Backup und Zwei-Geräte-Abnahme.

## T4a · Teamdaten sichern und Zugänge erneuern

Basis 7378ec6. SQLite-Online-Sicherung und Wiederherstellung in getrenntem Ordner geprüft. Windows-Build und 236 Tests bestanden. Kein Server angemietet. Nächster Schritt ist das abgetrennte Linux-Paket. Freebuff bearbeitet J06. Für Claude ist die N01-Nachweismatrix als getrennter Review vorgeschlagen.

## T3 · Teamchat, Aufgabenübergabe und Agentenvorlagen

Basis 2616d64. Server und Desktop gemeinsam aktualisieren. Der Chat ist für alle Teammitglieder sichtbar und hält die letzten 100 Nachrichten. Lokale Agenten erhalten beim Übernehmen einer Teamvorlage keine Position oder Freigabe. Die zuvor gleichnamigen CSS-Klassen beider Dialoge sind getrennt. Build und 235 Tests bestanden. Zwei-Profile-Test auch im Windows-Programmpaket bestanden. Für den externen Test fehlen Host und HTTPS-Adresse. GitHub Actions ist wegen der Kontomeldung weiterhin ungeprüft.

## T2 · Gemeinsame Arbeitsbereiche und Synchronisierung vorbereiten

Basis c0abeea. Auf ausdrücklichen Wunsch hat der gemeinsame Arbeitsbereich Vorrang. Der separate Server läuft auf Loopback und kann hinter einem HTTPS-Proxy betrieben werden. Es wurde keine Infrastruktur gebucht oder öffentlich bereitgestellt. Die erste UI-Prüfung fand nach dem Befüllen das Textfeld nicht mehr eindeutig. Mit expliziter Beschriftung bestanden der Zwei-Profil-Test und die Windows-Paketprüfung. GitHub startete den [T1-Paketlauf](https://github.com/umutlocke/NEXUS/actions/runs/52285653515) wegen Abrechnung oder Ausgabenlimit nicht. Keine Kontoeinstellungen geändert. Als Nächstes gemeinsame Vorlagen und Austausch im Team prüfen.

## T1 · Chats ordnen und Ergebnisse merken

Basis e9f3c83. Alle 128 IDs sind in der Arbeitsliste erfasst. T1 deckt Teile von CH-07, CH-09, CH-12, SP-01 und SP-02 ab. Die SQLite-Merker gelten für die Quelle und bleiben bei neuer Version erhalten. Lokale Chatmarkierungen gehören zum Gerät. Build, 231 Tests sowie chat-ui und results-ui bestanden. Als Nächstes folgt die Team-Synchronisierung.

## Workbench Phase 1 · Paketabnahme

Der [zweite Paketlauf](https://github.com/umutlocke/NEXUS/actions/runs/52280106443) zu b1f76a6 bestand für alle drei Plattformen. Die zugehörigen temporären GitHub-Artefakte sind [Windows x64](https://github.com/umutlocke/NEXUS/actions/runs/52280106443/artifacts/18043529536), [Mac Apple Silicon](https://github.com/umutlocke/NEXUS/actions/runs/52280106443/artifacts/18044850659) und [Mac Intel](https://github.com/umutlocke/NEXUS/actions/runs/52280106443/artifacts/18044800896). Für den Zugriff mit einem berechtigten GitHub-Konto anmelden. Die Versionsnummer ist weiterhin 0.9.0-beta.7. Zur Unterscheidung von früheren Paketen auf die Laufnummer achten.

Nächster Entwicklungspunkt bleibt J06. Die geplante Mehrfachprüfung von R7 auf dem Mac ist durch die Einzelprüfungen je Architektur noch nicht vollständig abgedeckt. Die visuelle Prüfung der übrigen Ansichten und der Vergleich des Renderer-Speichers bleiben offen.

## Workbench Phase 1 · Pakettests

Ausgangspunkt 693f435. Der [erste Paketlauf](https://github.com/umutlocke/NEXUS/actions/runs/52279215372) zeigte Windows-Kurzpfade im temporären Verzeichnis, ein Zeitlimit beim Anlegen von 78 Aufträgen und eine fehlende Testposition in der installierten Mac-App. Die Tests lösen temporäre Verzeichnisse nativ auf, bereiten den Datenbestand in einer Transaktion vor und legen die Position auch für Pakete an. Der simulierte Agentenvorschlag bleibt auf den Testhost beschränkt. Keine Änderung der Produktivberechtigungen oder Testzeitlimits. Nach dem Push die drei Plattformen separat prüfen.

## Workbench Phase 1 · Integration unter Windows

Ausgangspunkt war 21de97c mit den Windows-Prüfergebnissen über origin/main 53cc242. Die ZIP-Datei enthält einen älteren Projektstand. Der vollständige Patch scheiterte an den verschobenen Dokumenten. Deshalb wurden die Code- und Teständerungen gezielt übernommen und die Dokumentation in die aktuelle Struktur integriert. Das Skript `test:ram` fehlte im Patch und stammt aus der vollständigen Kopie. Die Git-Korrekturen R1 bis R7 bleiben erhalten.

Beim schnellen Öffnen von Karten und Wissen waren Felder vor der Übernahme der Formulardaten bedienbar. Der erste Korrekturversuch beim Schließen reichte nicht aus. Jetzt werden die Dialoge erst nach dem Rendern der Daten geöffnet und beim Schließen direkt zurückgesetzt. Board, Wissen und alle vier Ergebnisziele bestanden anschließend. Die gepackte Windows-Testkopie bestand ebenfalls den neuen Test.

Zum Nachstellen siehe [Workbench](WORKBENCH.md) und [Prüfergebnisse](UMSETZUNG.md). Nächster Schritt ist die Kontrolle der Plattformpakete und des Layouts bei kleinen Fenstern. J06 und die eigenständige R7-Abnahme am Mac bleiben getrennt. Keine neuen Modellaufrufe oder Änderungen an bestehenden Installern.

## R2 und R7 · Prüfung unter Windows

Ausgangspunkt 99153cc. Der Nutzer führte unter Windows einmal alle Tests und fünfmal tests/git.test.ts aus. R7 bestand in allen sechs Läufen. Rot war jedes Mal nur „R2: bricht bei geändertem Dateimodus nach der Bestätigung ab“. Ursache ist der Test: chmod ändert unter Windows kein Ausführungsrecht, dadurch blieb der Index unverändert und der Commit war zulässig. Mit core.fileMode=false ließ sich das unter Linux nachstellen. Der Test setzt den Modus jetzt mit git update-index --chmod=+x. core/ ist unverändert. Der erneute Lauf auf 53cc242 bestand unter Windows mit allen 225 Tests. Offen bleibt R7 unter macOS. Nächster Schritt ist J06.

## Struktur S1 bis S9 · Repository neu geordnet

Ausgangspunkt a87c844. Dokumente liegen unter `docs/`, das Vorschaubild unter `assets/`. Code, Tests, Skripte und Workflow sind unverändert. [Plan, Protokoll und Bericht](../planung/UMSTRUKTURIERUNG.md) nennen alle Pfade. Einstieg für alle Agenten ist AGENTS.md. Anschließend mit Freebuffs R1-Korrektur `675ff5e` zusammengeführt, dabei blieben beide Stände vollständig erhalten. Danach ebenso mit R2 bis R7 bis `2d0f53c`. Nächster Schritt ist die Plattformprüfung zu R7 unter Windows und macOS, danach J06. [Weitere Befunde](../reviews/BETA8-OFFENE-PUNKTE.md)

## R7 · Prozessende und Aufräumen nach Ausgabelimit

Ausgangspunkt c3a3166 (R6). Regressionstest zuerst: tests/git.test.ts ließ eine Git-Attrappe 9 MiB ausgeben, SIGTERM ignorieren und nach 500 ms eine Markierung schreiben. Mit der bisherigen execFile-Logik lief der Test 4539 ms statt unter 2500 ms und die Markierung entstand, weil der Prozess nach dem Ausgabelimit weiterlief. core/git.ts führt Git jetzt über spawn aus, begrenzt stdout auf das übergebene Maximum und stderr auf 64 KiB, sendet bei Überschreitung SIGTERM, eskaliert nach 200 ms zu SIGKILL und wartet vor dem Auflösen auf exit und close. Auch der Timeout nutzt diesen Weg. snapshotIndex entfernt seinen eigenen temporären Ordner (nexus-index- direkt unter dem kanonischen tmpdir, kein Link) über removeOwnTemp mit begrenzten Wiederholungen (rmSync recursive, maxRetries 8, retryDelay 50 ms) und klarer Fehlermeldung. tests/git.test.ts räumt im afterEach nur eigene nexus-git--Ordner direkt unter tmpdir ab, wiederholt bei EPERM/EACCES/EBUSY/ENOTEMPTY bis zu 8-mal mit wachsendem Abstand, sammelt Fehler und wirft eine klare Meldung; keine Assertion wurde entfernt oder abgeschwächt. Build und 225 Tests in 29 Dateien sowie tests/project-ui.mjs unter Xvfb bestanden; der R7-Regressionstest lief auf Linux fünfmal hintereinander durch. Windows und macOS standen in dieser Umgebung nicht zur Verfügung; dort wurde R7 nicht geprüft, die geforderte Mehrfachprüfung unter diesen Systemen bleibt offen. Keine Modell- oder Live-Aufrufe. Nächster Schritt: R7 unter Windows und macOS prüfen, danach J06; J06 wurde nicht begonnen.

## R6 · Branch und Tag mit identischem Namen

Ausgangspunkt 94492b1 (R5). Regressionstest zuerst: Bei Branch other und Tag other lieferte for-each-ref über %(refname:short) den Namen heads/other; die Liste zeigte heads/other, die aktive Markierung war false und der Wechsel fand den Branch nicht. core/git.ts liest Branches jetzt über %(refname) und entfernt in parseBranches gezielt das Präfix refs/heads/; Upstreams werden aus %(upstream) gebildet und refs/remotes/ bzw. refs/heads/ gezielt entfernt. Kurzformen aus bestehenden Aufrufen bleiben unterstützt. Der neue Regressionstest in tests/git.test.ts prüft Liste mit Branch other und Tag other, aktive Markierung, Wechsel auf other und zurück auf main sowie volle Referenzen in parseBranches. Build und 224 Tests in 29 Dateien sowie tests/project-ui.mjs unter Xvfb bestanden. Keine Modell- oder Live-Aufrufe. Nächster Schritt: R7.

## R5 · Freigabegrenzen und Klonziel

Ausgangspunkt 2b1903f (R4). Regressionstests zuerst: Vormerken, Commit, Branch anlegen und Branchwechsel liefen bei writable=false durch; der Renderer konnte beim Klonen einen freien Zielpfad senden. Projects.requireWrite(id) prüft jetzt die Sitzungsfreigabe im Hauptprozess und wird von git-stage, git-commit, git-create-branch und git-switch-branch sowie von Projektschreibzugriffen aufgerufen. Die Freigabe „Bearbeiten erlauben“ gilt bewusst gemeinsam für Editor und Git-Schreiben in dieser Sitzung; Systemdialog, Git-Reiter (Hinweis bei gesperrtem Zustand), Schaltflächen und Tooltip benennen diesen Umfang. Agenten liefern weiterhin nur Vorschläge, Rollenrechte bleiben getrennt. Beim Klonen bindet pick-clone-target das native Ergebnis über bindCloneTarget an Pfad und Verzeichnisidentität; clone-repo akzeptiert nur den ausgewählten Pfad und Clones.run prüft Identität und Leerstand unmittelbar vor dem Start erneut. Ein abweichender, fehlender oder ausgewechselter Zielordner wird vor jedem Git-Aufruf abgewiesen. Regressionstests decken Schreibfreigabe und Entzug in tests/projects.test.ts, Zielbindung, ausgewechselten Ordner und belegten Ordner in tests/clone.test.ts sowie die Hauptprozess-Ablehnung per IPC, UI-Hinweise und Klonziel-Fälle in tests/project-ui.mjs ab. Build und 223 Tests in 29 Dateien sowie tests/project-ui.mjs unter Xvfb bestanden. Keine Modell- oder Live-Aufrufe. Nächster Schritt: R6.

## R4 · Sensible Namen

Ausgangspunkt 7414517 (R3). Regressionstests zuerst: sensitivePath lieferte für .env und .env.production false; jetzt erkennt sensitiveName zusätzlich .env-Varianten (.env, .env.*, .envrc), .npmrc, .yarnrc, .pypirc, .netrc, .git-credentials, .htpasswd, .dockercfg, .docker, id_rsa/id_ed25519/id_ecdsa/id_dsa samt _sk-Varianten sowie Schlüssel- und Zertifikatsendungen wie pem, pfx, p12, p8, key, jks, keystore, ppk, kdbx, gpg, pgp, asc und ovpn. sensiblePath prüft jeden Pfadabschnitt, also auch Unterordner; sensitiveStaged berücksichtigt bei Umbenennungen alten und neuen Pfad. Die Oberfläche markiert sensible Zeilen und Umbenennungen, warnt bei der Auswahl vor dem Vormerken, im Indexvergleich und in der Commit-Bestätigung einschließlich des Hinweises auf ein sensibles Umbenennungs-Original. Meldungen und Vorschauen enthalten nur Pfade, keine Dateiinhalte; der Namensfilter bleibt ein Hinweis und kein vollständiger Geheimnisschutz. Zwei neue Regressionstests in tests/git.test.ts prüfen .env, .env.production, .npmrc und Schlüsseldateien in Unterordnern, beide Umbenennungsseiten, die Bestätigungspflicht und fehlende Inhalte in Meldungen; tests/project-ui.mjs deckt die Warnung vor dem Vormerken, die Umbenennung und die Bestätigung ab. Build und 221 Tests in 29 Dateien sowie tests/project-ui.mjs unter Xvfb bestanden. Keine Modell- oder Live-Aufrufe. Nächster Schritt: R5.

## R3 · Abweichende Git-Konfiguration beim Klonen

Ausgangspunkt 66126a0 (R2). Regressionstests zuerst: Mit temporärer globaler Konfiguration core.autocrlf=true und core.eol=crlf erschienen frisch geklonte LF-Dateien als geändert und enthielten CRLF; auch .gitattributes-Dateien wurden umgewandelt. core/clone.ts übergibt git clone jetzt die Kommandozeilenoptionen -c core.autocrlf=false -c core.eol=native. Sie gelten nur für diesen Checkout, ändern weder System- noch globale Git-Einstellungen und werden nicht in die lokale Repository-Konfiguration geschrieben. NEXUS-Status und -Diff lesen weiterhin isoliert ohne System- und globale Konfiguration; gespeicherte CRLF-Inhalte, LF-Dateien und .gitattributes-Regeln (text eol=crlf, text eol=lf, -text) bleiben wirksam, echte Änderungen werden angezeigt und sind vormerkbar. Zwei neue Tests in tests/clone.test.ts prüfen den Klon mit simulierter globaler autocrlf-Konfiguration, unveränderte Benutzerkonfiguration, sauberen Status, echte Änderungen, Diff und Vormerken sowie LF, CRLF und .gitattributes. Build und 219 Tests in 29 Dateien bestanden; tests/project-ui.mjs lief lokal unter Xvfb auch mit simulierter globaler autocrlf=true-Konfiguration durch. Keine Modell- oder Live-Aufrufe. Nächster Schritt: R4.

## R2 · Bestätigten Inhalt binden

Ausgangspunkt 675ff5e (R1). Regressionstests zuerst: Nach einer Vormerkung wurde derselbe Pfad extern mit neuem Inhalt oder neuem Modus vorgemerkt; der alte Commit-Aufruf übernahm den neuen Inhalt. Eine fremde Teilvormerkung wurde beim erneuten Vormerken überschrieben, und nach einem Branchwechsel committete die alte Pfadliste auf dem anderen Branch. core/git.ts erstellt nun über previewCommit (Kanal git-commit-preview) im Hauptprozess eine Referenz, gebunden an Projekt-ID, Projektstamm, HEAD-Ref/Branch bzw. losgelösten Stand, Commit-ID, exakte Indexeinträge aus ls-files --stage (Pfad, Modus, Objekt-ID, Stufe) und einen isolierten Baum aus einer Kopie des echten Index. Der Commit prüft Referenz, HEAD und Indexstand erneut, schreibt den bestätigten Baum mit commit-tree (ohne Hooks) und aktualisiert die Referenz per CAS (update-ref mit altem Wert); der echte Index wird nie zurückgesetzt. Bei Abweichung wird die Referenz verworfen und eine neue Vorschau verlangt. Eigene Vormerkungen werden als exakte Indexeinträge je Pfad geführt, nicht nur als Pfadnamen; fremde oder teilvorgemerkte Einträge blockieren git add und erscheinen als fremd. Schreiboperationen (Vormerken, Commit, Branch anlegen/wechseln, Vorschau) laufen je Repository in einer Warteschlange. Die Oberfläche holt die Bestätigungsliste über gitCommitPreview und zeigt fremde, sensible und umbenennungsbedingte Pfade aus der Serverantwort; bei ungültiger Referenz schließt sie die Bestätigung und lädt den Status neu. Tests in tests/git.test.ts decken geänderten Inhalt, Modus, zusätzliche Datei, beide Seiten einer Umbenennung, fremde Teilvormerkung, Branchwechsel, Projektbindung und gleichzeitigen Commit ab. Build und 217 Tests in 29 Dateien bestanden; tests/project-ui.mjs lief lokal unter Xvfb durch. Keine Modell- oder Live-Aufrufe. Nächster Schritt: R3.

## R1 · Ignorierte Dateien beim Branchwechsel schützen

Ausgangspunkt a87c844 und Prüfbericht zur Gegenprüfung J01 bis J05. Regressionstest zuerst: Auf main lag eine ignorierte lokale privat.txt, während der Zielbranch dieselbe Datei versioniert enthielt; der bisherige Wechsel ersetzte den lokalen Inhalt ohne Warnung. core/git.ts übergibt git switch jetzt --no-overwrite-ignore. Kollisionen werden vor jeder Änderung mit klarer Meldung abgebrochen; eine Git-Version ohne diese Option bricht ebenfalls sicher ab. Lokale Datei, HEAD, Branch und Index bleiben erhalten, es gibt keine Ablage. Zwei neue Tests in tests/git.test.ts prüfen Kollision und fehlende Option mit einer Git-Attrappe, außerdem einen sauberen Wechsel ohne Kollision. Build und 209 Tests in 29 Dateien bestanden. Keine Modell- oder Live-Aufrufe. Nächster Schritt: R2.

## J05 · Branches

Ausgangspunkt f53e7ed. core/git.ts ergänzt branches, createBranch und switchBranch. branches liest den Status und lokale Branches per for-each-ref (Name, Commit, Upstream, aktiv) ohne Dateien, Index oder Konfiguration zu ändern. createBranch prüft Namen und vorhandenen Commit und legt den Branch mit git branch --no-track -- <name> HEAD am aktuellen Stand an, ohne zu wechseln; bei leerem Repository erscheint eine klare Meldung. switchBranch akzeptiert nur vorhandene lokale Branches und nur bei sauberem Stand: ungelöste Konflikte, vorgemerkte, geänderte oder neue Dateien werden vor Git abgewiesen; der aktive Branch und alle Änderungen bleiben erhalten. git switch läuft mit --no-guess, submodule.recurse=false, rebase.autoStash=false und deaktivierten Hooks (core.hooksPath auf dem Nullgerät). Es gibt kein stash, kein autostash und keine automatische Bereinigung. Branchnamen validiert shared/project.ts (validBranchName, gitBranchRequest): 1 bis 200 Zeichen, keine Steuerzeichen, Leerzeichen, ~ ^ : ? * [ \, kein .., //, @{, führender Strich, Punkt am Ende, .lock-Komponenten, @ oder HEAD sowie keine Bidi-Steuerzeichen; Unicode bleibt erlaubt. Kanäle git-branches, git-create-branch und git-switch-branch; Schreibkanäle sind während Klon oder Agentenauftrag gesperrt. Der Reiter Git zeigt eine Branchliste mit Markierung aktiv, ein Formular Branch anlegen mit Ungültig-Hinweis und Wechseln-Knöpfe je Branch. Die Oberfläche prüft vor dem Wechseln offene Editorentwürfe und bricht mit Hinweis ohne Git-Aufruf ab; nach erfolgreichem Wechsel werden Editor, Diff und Commit-Bestätigung zurückgesetzt. Fünf neue Tests in tests/git.test.ts (Liste und Anlage ohne Wechsel, Namensprüfung, Wechsel nur bei sauberem Stand ohne Ablage, Konflikte, Hooks). tests/project-ui.mjs prüft Anlage, ungültigen Namen, blockierten Wechsel durch nicht versionierte Datei und durch ungespeicherten Entwurf, sauberen Wechsel hin und zurück sowie unveränderten Stand; lief lokal unter Xvfb durch. Fehlversuche im UI-Test: Die neue Branch-Sektion wuchs durch die globale section-Regel und ließ Statusgruppen überlappen; workspace.css setzt Gruppen und Branch-Sektion jetzt auf natürliche Höhe. Außerdem war ein Text-Selektor mehrdeutig und ist jetzt auf role alert eingegrenzt. Build und 207 Tests in 29 Dateien bestanden. Keine Modell- oder Live-Aufrufe. Nächster Schritt ist J06.

## J04 · Gezielt vormerken und committen

Ausgangspunkt 16f7a11. core/git.ts ergänzt stage und commit. stage nimmt nur Pfade, die im aktuellen Status als Arbeitsbaumänderung oder neue Datei stehen; ungelöste Konflikte sind nicht vormerkbar. git add läuft ohne Shell mit fester Argumentliste und wörtlichen Pfaden nach --. Vor und nach dem Vormerken liest das Modul den Index und vergleicht ihn: neu vorgemerkte und entfernte Pfade, fremd vorgemerkte Pfade (nicht in dieser Sitzung ausgewählt) und sensible Namen (gleiches Muster wie im Editor, ausgelagert nach shared/project.ts). commit verlangt die exakt bestätigte Indexliste und weist jede Abweichung ab, ohne den Index zu verändern; fremde Vormerkungen und sensible Namen brauchen je eine ausdrückliche Bestätigung. Hooks werden als Codeausführung behandelt: core.hooksPath zeigt auf das Nullgerät, --no-verify ist gesetzt, Signaturprogramme sind aus (commit.gpgsign=false), Wartungsjobs aus. Name und E-Mail liest das Modul nur lesend aus der Git-Konfiguration des Benutzers und übergibt sie als -c-Argumente; fehlt beides, erscheint eine klare Meldung. Kanäle git-stage und git-commit mit strikten Schemas (maximal 1000 eindeutige Pfade, Nachricht bis 4000 Zeichen, keine Steuerzeichen), gesperrt während Klon oder Agentenauftrag. Der Reiter Git hat Auswahlkästchen, Knopf Vormerken, Anzeige des Indexvergleichs, Marken fremd und sensibel sowie das Commitformular mit zweistufiger Bestätigung; Abbrechen ruft kein Git auf und lässt Vormerkungen und Index unverändert. Sechs neue Tests in tests/git.test.ts (Auswahl und Indexvergleich, fremde und sensible Meldungen, Bestätigungsliste und Indexänderung, Hooks mit .git/hooks und core.hooksPath, fehlende Identität, ungültige Eingaben). tests/project-ui.mjs prüft Vormerken, Indexvergleich, Abbruch, fremde Bestätigung, sensiblen Commit und die Commit-Inhalte und lief lokal unter Xvfb (virtuelles Display) durch. Fehlversuch im UI-Test: Das Test-Repository hatte keine Git-Identität und die Diff-Basis war HEAD~2 statt HEAD~1; beides im Test korrigiert (lokale Identität im Test-Repository, Vergleich gegen HEAD~1). Build und 202 Tests in 29 Dateien bestanden. Keine Modell- oder Live-Aufrufe. Nächster Schritt ist J05.

## J03 · Repository öffnen und klonen

Ausgangspunkt bdd0426. Die Klon-Logik liegt in core/clone.ts. cloneSource erlaubt nur HTTPS ohne Zugangsdaten, SSH (ssh://… und git@host:pfad) und absolute lokale Pfade; http, file, git, ext, führende Striche, Steuerzeichen, Abfrage- oder Anhangdaten und eingebettete Passwörter oder Token werden abgewiesen. Bei HTTPS wird auch ein Benutzername abgewiesen, weil dort häufig Token stehen. Die Anmeldung übernimmt das System: Der Klonprozess lädt weiterhin die globale und System-Konfiguration von Git (Credential Helper, SSH-Agent), setzt aber GIT_TERMINAL_PROMPT=0. Mit protocol.allow=never, Freigaben nur für https, ssh und file, --no-recurse-submodules und -c submodule.recurse=false entstehen keine automatischen Submodule; ein Test mit submodule.recurse=true in der Konfiguration bestätigt das. Ziel muss ein vorhandener, leerer Ordner ohne Verknüpfung sein; belegte, fehlende, relative oder verlinkte Ziele, Dateisystemstamm und UNC-Pfade werden vor dem Start abgewiesen. Nach Erfolg meldet Clones den Zielordner über Projects.add als Projekt an; es startet schreibgeschützt. Abbrechen beendet die eigene Prozessgruppe (POSIX) oder den Prozessbaum (taskkill unter Windows) und meldet „Klonen abgebrochen.“; ein Zeitlimit von fünf Minuten beendet hängende Läufe. Unvollständige Zielordner werden nicht automatisch gelöscht. Das Schließen des Fensters bricht einen laufenden Klon ab. Kanäle pick-clone-target, clone-repo und cancel-clone; clone-repo ist während eines laufenden Klons oder Agentenauftrags gesperrt. Das Projektfenster hat im Kopf den Knopf Klonen mit Formular für Adresse und Zielordner. Lokale Repository-Ordner öffnet weiterhin „Ordner öffnen“ mit Identitätsprüfung. Acht neue Tests in tests/clone.test.ts (Quellenprüfung, lokaler Klon, belegte Ziele, Nicht-Repositories, Submodule mit Systemkonfiguration, fehlendes Git, Abbruch, Zeitlimit); tests/project-ui.mjs prüft das Klonen und ein belegtes Ziel, lief lokal mangels Display aber nicht. Fehlversuch: https://host/team sollte zunächst als ungültig abgewiesen werden; ein Pfad mit einem Abschnitt ist zulässig und bleibt erlaubt. Build und 196 Tests in 29 Dateien bestanden. Keine Modell- oder Live-Aufrufe. Nächster Schritt ist J04.

## M01/M02 · Zentrale Rechteprüfung und Datei- und Prozessgrenzen

Ausgangspunkt 15e85e6. shared/api.ts führt 15 Rechte in der Positionsrichtlinie: online, review, context, contact sowie filesRead, filesCreate, filesEdit, filesDelete, terminal, processes, git, installation, delegation, knowledge und paidModels. Die elf neuen Rechte beginnen bei „verboten“; alte Positionsdaten werden vom Parser ohne neue Freigaben ergänzt. core/rights.ts ist die zentrale Entscheidung: je Position gilt role.policy, zusätzlich kann project_rights je Projekt und Rolle eine abweichende Regel (allow, ask, deny) speichern; ohne Freigabe bleibt ein Recht verboten. Roster.capture, Chat, TaskRunner und Proposals fragen nur noch über Rights.level. Proposals prüft Dateien lesen, Dateien bearbeiten, Kontext und bei Online-Anbietern den Internetzugriff; ein Verbot sperrt auch den direkten Aufruf, „Vorher fragen“ erscheint im bestehenden Bestätigungsdialog. Agentenantworten gelten nur als JSON mit genau dem Feld text; weitere Felder werden verworfen. Rechte ändert nur der Benutzer über save-team, save-project-right und die strikten Schemas. Die neuen Kanäle project-rights und save-project-right liefern und ändern Abweichungen; das Projektfenster hat dafür den Reiter Rechte. Beim Vergessen eines Projekts entfallen seine Abweichungen. Ein Versuch, Agenten den Reiter oder die Kanäle ändern zu lassen, besteht nicht; das Modell hat keinen Zugriff auf IPC.

M02: Projects.resolve prüft die Ordneridentität weiter vor jeder Operation; neue Tests ersetzen den Projektordner und erwarten eine Sperre. id_ecdsa, id_dsa, .ppk und .kdbx sind zusätzlich gesperrt; Dateien mit Setuid-, Setgid- oder Sticky-Bit bleiben gesperrt. Git akzeptiert eine .git-Datei nur, wenn ihr Ziel ohne Verknüpfungen im Projekt bleibt; Symlinks und ungültige Inhalte werden abgewiesen. Git prüft die Projektidentität vor und nach jedem Aufruf. Die Benutzer-Shell bleibt von den Agentenprozessen getrennt; Agenten starten weiterhin nur die festen CLI-Aufrufe. Neun neue Tests in tests/rights.test.ts, tests/projects.test.ts und tests/git.test.ts; tests/chat.test.ts und tests/profiles-ui.mjs an die neuen Bezeichnungen angepasst. Build und 188 Tests in 28 Dateien bestanden. Die Electron-UI-Tests wurden angepasst, liefen lokal mangels Display aber nicht. Keine Modellaufrufe. Nächster Schritt ist J03.

## J02 · Git-Ansicht und Diff

Ausgangspunkt 09bd4ad. core/git.ts liest Diffs einer gemeldeten Änderung: Index gegen HEAD (--cached), Arbeitsbaum gegen Index und neue Dateien gegen /dev/null (--no-index). Bei Umbenennungen gehen alter und neuer Pfad an Git, damit die Umbenennung sichtbar bleibt. --no-ext-diff, --no-textconv, --no-color, --no-pager, GIT_LITERAL_PATHSPECS=1, GIT_OPTIONAL_LOCKS=0 und --no-optional-locks halten Hilfsprogramme, Pfadmagie und Schreibzugriffe fern; die Umgebung enthält keine Trace- oder Helfervariablen. --numstat trennt Binärdateien, für die kein Text zurückkommt; Textdiffs enden bei 512 KiB mit truncated. Nur Pfade aus dem aktuellen Status sind zugelassen. ui/workspace.tsx zeigt im Reiter Git Branch, Abstand, Gruppen (Konflikte, Index, Arbeitsbaum, Neu) und einen Aktualisieren-Knopf; ein Klick öffnet den Diff rechts, Binärdateien und Kürzung werden benannt. Status und Diff werden nicht protokolliert. Vier neue Diff-Tests in tests/git.test.ts samt Index- und Dateischutz; tests/project-ui.mjs prüft Reiter, Gruppen, Aktualisieren, Umbenennung, Binärdatei und Diff, lief lokal aber mangels Display nicht. Build und 179 Tests in 27 Dateien bestanden. Keine Modell- oder Live-Aufrufe. Nächster Schritt ist J03 nach M01/M02.

## J01 · Git-Status lesen

Ausgangspunkt 427f21e. Neues Hauptprozessmodul core/git.ts liest den Status mit fester Git-Argumentliste ohne Shell. Der IPC-Kanal git-status nimmt nur eine registrierte Projekt-ID an; Projects.root prüft Registrierung und Ordneridentität. Im Projektstamm muss .git als Ordner oder Datei liegen, damit auch ein Unterordner eines anderen Repositories abgewiesen wird. GIT_CONFIG_NOSYSTEM, GIT_CONFIG_GLOBAL auf das Nullgerät, GIT_CEILING_DIRECTORIES, GIT_OPTIONAL_LOCKS=0 und --no-optional-locks halten fremde Konfiguration, Netzzugriffe und Indexschreibzugriffe fern; protocol.allow=never und core.fsmonitor=false sperren Transporte und Monitor-Hooks. Porcelain v2 wird mit NUL-Trennung ausgewertet: Branch, Commit, Upstream, Abstand sowie geänderte, umbenannte, ungelöste und neue Einträge. J01 enthält keine Oberfläche und keine Schreibaktionen. Acht neue Tests in tests/git.test.ts decken fehlendes Git, unbekannte IDs, Nicht-Repository, leeres Repository, lokale Änderungen, Umbenennung, Konflikt, Leerzeichen, Unicode und unveränderten Index ab. Build und 175 Tests in 27 Dateien bestanden. Keine Modell- oder Live-Aufrufe. Die Arbeitskopie war ohne Git-Zugang; der Stand wurde über die GitHub-Schnittstelle auf main gesichert. Nächster Schritt ist J02 mit der Git-Ansicht.

## Arbeitsliste nach Beta 7

Ausgangsstand 3827584. [FREEBUFF.md](../ki-agenten/FREEBUFF.md) ordnet die bekannten offenen Punkte aus Spezifikation, Code und Abnahmeprotokollen. Beim Abgleich keine offenen GitHub-Issues oder Pull Requests. Die Reihenfolge ist ein Vorschlag. Das Repository bleibt die gemeinsame Quelle. Freebuff wird von Hand gestartet und begleitet. Noch keine Implementierung von Beta 8.

## Beta I4 · Geprüfte Beta 7 und Anleitung für beide Rechner verlinken

Auf f5aef6b aufgebaut. I1 04982b9, I2a 8db897e, I2b 8489163, I3a dab5cf8, I3b 4832458, I3c 853c314. Alle Pakete stammen aus 9a802fb. Danach änderten sich ausschließlich Tests und Dokumentation. Der erste Intel-Job 161242668087 bekam keinen Runner und wurde von GitHub abgebrochen. Der gezielte zweite Versuch 161249953813 lief mit unverändertem Code. Nach einem 404 der Integration bestätigte die GitHub-API die Jobs und drei Archive in Lauf 52145068403. Nächster Schritt ist der Vergleich beider persönlichen Berichte.

## Beta I4 · Windows und Apple Silicon zur internen Prüfung bereitstellen

Auf 9e03367 aufgebaut. Lauf 52145068403 hat zwei geprüfte Artefakte. Der Job 161242668087 für Intel macOS steht seit mehr als zehn Minuten in der Warteschlange. Nach der Prüfung die gemeinsame Tabelle umstellen.

## Beta I4 · Konflikte und Projektgrenzen im Test abdecken

Auf 9a802fb aufgebaut. Windows-Paket und Profilwechsel aus Beta 6 bestanden. Temporäre Beta-6-Kopie entfernt. Paketinhalt unverändert. Drei zusätzliche Tests decken die Grenzen während laufender Anfragen ab. GitHub-Prüfung läuft noch.

## Beta I4 · Paketkandidat 0.9.0-beta.7 mit Projekttest bauen

Auf 853c314 aufgebaut. GitHub prüft den Explorer an allen drei Paketen mit temporären Projektdateien. Windows-Umstieg lokal aus der separaten Beta-6-Referenz prüfen. Bis dahin bleibt der bisherige Download verlinkt.

## Beta I3c · Dateianlage und Neustart separat absichern

Auf 4832458 aufgebaut. Vor dem Paketbau wurde die IPC-Anlage unabhängig vom Formular geprüft. Persistenztest startet die Datenbank zweimal. Nächster Schritt I4.

## Beta I3b · Agentenentwürfe im Editor prüfen und verwerfen

Auf dab5cf8 aufgebaut. Agentenprofil im geöffneten Editor auswählen. Windows-Test einschließlich Vorschau und Verwerfen mit reinem Testanbieter bestanden. Nutzungsgrenzen in BETA7.md. Paketabnahme steht aus.

## Beta I3a · Agentenvorschläge pro Datei autorisieren und prüfen

Auf 8489163 aufgebaut. Zehn Projekttests mit temporären Dateien und simuliertem Anbieter bestanden. Die neue Anfrage nutzt die bestehenden Anbieteradapter und Sperre für parallele Aufträge. I3b verbindet sie mit dem Editor.

## Beta I2b · Explorer, Texteditor und Änderungsvergleich bedienen

Auf 8db897e aufgebaut. In der Seitenleiste Projekte öffnen. tests/project-ui.mjs verwendet einen temporären Ordner und simuliert nur die nativen Dialogantworten. Windows-Test bestanden. Als Nächstes Vorschläge mit einem ausgewählten Profil.

## Beta I2a · Schreibfreigabe, Versionsprüfung und Rücknahme absichern

Auf 04982b9 aufgebaut. Schreibfreigabe über einen nativen Dialog pro Projekt und Sitzung. Fünf Dateitests außerhalb der Windows-Sandbox bestanden. Die Bedienoberfläche folgt in I2b.

## Beta I1 · Lokale Projektordner und begrenzten Dateizugriff einführen

Ausgangspunkt 238180d. Mehrere lokale Ordner sind über SQLite registriert. Die Sandbox blockierte die Test-Junction mit EPERM. Drei Tests im separaten Windows-Testverzeichnis bestanden außerhalb der Sandbox. Nächster Schritt ist der Editor.

## Beta H4 · Geprüfte Beta 6 für Windows und macOS verlinken

Auf 20a4a11 aufgebaut. H1 7fbfcfa, H2 9249a93, H3 0f0d927. Pakete aus 0eb1a49. Die späteren Änderungen betreffen nur Tests und Dokumentation. Nach einem 404 der Integration bestätigte die GitHub-API alle drei Jobs und Downloads in Lauf 52141978636. Die temporäre Beta-5-Referenz wurde nach dem Test entfernt. Als Nächstes getrennte persönliche Testberichte vergleichen.

## Beta H4 · Wiederaufnahme und Verbrauchsgrenzen absichern

Auf 0eb1a49 aufgebaut. Der Paketstand bleibt identisch. Nur zusätzliche Tests und Dokumentation. Windows-Paket, Neustart und Umstieg von Beta 5 mit temporärem Profil bestanden. Die GitHub-Prüfung aller Plattformen läuft noch.

## Beta H4 · Paketkandidat 0.9.0-beta.6 bereitstellen

Auf 0f0d927 aufgebaut. Nach dem Push den Paketlauf für alle drei Plattformen prüfen. Die lokale Referenz für Beta 5 dient dem erneuten Windows-Profiltest.

## Beta H3 · Abstimmung im Board auswählen und Empfänger prüfen

Auf 9249a93 aufgebaut. Der erweiterte Board-Test sucht die Aufrufnummer innerhalb des neuen Protokolltexts. Windows-Test einschließlich Pause, Wiederaufnahme und Modellwechsel bestanden. H4 prüft den Paketbau.

## Beta H2 · Prüfentscheidung, Modellwechsel und Pausen ausführen

Auf 7fbfcfa aufgebaut. Die Ausführung unterstützt jetzt die vorbereiteten Planvarianten. H3 ergänzt die bewusste Auswahl und Empfängervorschau. Am Testadapter führten zwei Limitpausen zu genau vier Aufrufen inklusive Abschlussprüfung.

## Beta H1 · Abstimmung und Ersatzmodell im Plan festlegen

Ausgangspunkt bd13bd9. Für Beta 6 ist die begrenzte Abstimmung aus BETA5.md gewählt. Die Beta-5-Referenz für den Umstieg liegt außerhalb des Repositorys. Die Ausführung mit Abstimmung bleibt bis H2 gesperrt.

## Beta G4 · Geprüfte Pakete und Umstieg für Beta 5 dokumentieren

Auf 6ef7e91 aufgebaut. G1 8ee21a2 und 876e6b6, G2 554cf72 und d034422, G3 82e803d und 47e18e6. Die GitHub-Integration meldete 404. Der Abgleich über die GitHub-API bestätigte die drei Jobs und Archive in Lauf 52140080116. Die temporäre Beta-4-Kopie wurde nach erfolgreichem Umstieg entfernt. Nächster Schritt ist der Vergleich beider Rechner gemäß BETA.md.

## Beta G4 · Paketkandidat 0.9.0-beta.5 prüfen

Ausgangspunkt 47e18e6. Die separate Referenz für den Umstieg wurde aus dem entpackten Programm von Beta 4 erstellt. Alle drei GitHub-Jobs vor der Verlinkung prüfen.

## Beta G3 · Modellpool und lokale Berechnung im Board anbieten

Auf 82e803d aufgebaut. Unter Aufgaben die automatische Modellwahl aktivieren. Nur lokal ist anfangs an. Der erste Desktop-Test fand 408 in Absatz und Eingabefeld. Jetzt prüft er den Ergebnisabsatz. Die Wiederholung bestand. Alte Aufgaben erhalten keine ungesetzten optionalen Felder.

## Beta G3 · Modellwahl und begrenzte Hochstufung je Schritt

Auf d034422 aufgebaut. Laufzeit prüft Profilbereitschaft, Modellpool und Fähigkeiten vor Ausführung. 21 Router- und Runner-Tests bestanden. Es folgt die Bedienung im Board.

## Beta G2 · Ollama und LM Studio in Profile und Aufträge einbinden

Auf 554cf72 aufgebaut. Unter Agenten verwalten Anbieter und lokale Modellkennung wählen. Lokale Reviews kombinieren Ollama und LM Studio. Bestehende Reviews behalten die CLI-Paarung. Modelle mit Schrägstrichen sind im aktuellen Kennungsformat ausgeschlossen.

## Beta G2 · Lokale Modelladapter und Streaming prüfen

Auf 876e6b6 aufgebaut. Ollama meldete keine installierten Modelle. Mit simulierten HTTP-Antworten getestet. Nächster Schritt ist die Einbindung in Profile und Ausführung.

## Beta G1 · Skills in Auftrag, Board und Übergabe verwenden

Auf 8ee21a2 aufgebaut. Neue Skills unter skills/<id>/SKILL.md wie in skills/review anlegen. Erste Zeile ist JSON, darunter steht die Anleitung. Nach Git-Abgleich neu starten. Lokale Entwürfe bleiben im App-Profil.

## Beta G1 · Gemeinsame Anleitungen pro Schritt prüfen

Ausgangspunkt d475a76. G2a bleibt erhalten. Der erste Test deckte zu kurze Stichwörter im Rechen-Skill auf. Nach Korrektur den Katalog in Board und Übergabe einbinden.

## Beta G2a · Freebuff-Übergabe im Chat mit Vorschau und Rückgabe anbieten

Auf b3c35d1 aufgebaut. Die Anleitung steht in README.md. G1 sollte die drei festen Anleitungen in ui/manual.tsx durch den gemeinsamen Katalog ersetzen. Der Desktop-Test simuliert die Zwischenablage. Freebuff wurde weder installiert noch aufgerufen.

## Beta G2a · Manuelle Aufträge und Antworten lokal zuordnen

Auf 3c9f69c aufgesetzt. G2a wird auf Wunsch vor G1 umgesetzt. Zwei Tests für getrennte Räume und ungültige Daten bestanden. Als Nächstes Auswahl, Vorschau und Rückgabe in der Chatansicht ergänzen.

## Beta G · Manuelle Freebuff-Übergabe für Beta 5

Auf df4993b aufgesetzt. [G2a im Arbeitsplan](../beta/BETA5.md) beschreibt den vereinbarten Austausch per Zwischenablage. Den ursprünglichen Auftrag beim Wechsel ins Terminal erhalten und die Herkunft der eingefügten Antwort sichtbar machen. Die Umsetzung beginnt wie geplant mit G1.

## Beta G · Planung für Beta 5

Ausgangspunkt ae5d5e9. [Arbeitsplan für Beta 5](../beta/BETA5.md). Mit G1 beginnen. Im vorhandenen Aufgabenplaner werden Profile anhand von Schlüsselwörtern ausgewählt. Die Modellkennung ist bisher an das Profil gebunden. Für G2 und G3 Anbieterfähigkeiten getrennt von Rolle, Skill und Modellwahl behandeln. Die Angaben zu Freebuff wurden nach Prüfung der Anbieterbedingungen aktualisiert.

## Beta F3 · Interne Beta 0.9.0-beta.4

Ausgangspunkt 1b695a1. Die [Anleitung für zwei Rechner](../beta/BETA.md) enthält den Dashboard-Test. Alle drei Pakete stammen aus [Lauf 51869514959](https://github.com/umutlocke/NEXUS/actions/runs/51869514959) zum Stand 17fbcd7. Seitdem kamen ein zusätzlicher Test und Dokumentation hinzu.

| Schritt | Zwischenstand | Ergebnis |
|---|---|---|
| F1 · Aufgaben und Messwerte | `2d6dc65` | `75a6be1` Dashboard, Filter und Kartenaufruf |
| F2 · Chataktivität | `af28108` | `7d109ec` Graphvorschau und direkte Raumwahl |
| F3 · Paketprüfung | `17fbcd7` | `509b99f` Profilübernahme und Rangfolge der Kontakte |

Vor dem Update die alten Berichte exportieren und bei geschlossener App den Profilordner sichern. Beide Tester prüfen ihre eigene lokale Übersicht. Gleiche Aktionen müssen zum gleichen Status führen. Die absoluten Zähler hängen vom jeweiligen Datenbestand ab. Für einen Fehler am besten eine künstliche Karte und die genaue Klickfolge angeben.

## Beta F3 · Profilwechsel und Begrenzung der Vorschau

Geprüft mit dem Paketstand 17fbcd7. Windows-Umstieg, Neustart und Dashboard bestanden. Die temporäre Programmkopie wurde nach der Prüfung entfernt. Nach dem Paketbau kam ein Test für die Auswahl der drei stärksten Verbindungen hinzu. Die übrigen Plattformprüfungen stehen noch zur abschließenden Auswertung an.

## Beta F3 · Paketkandidat 0.9.0-beta.4

Auf 7d109ec aufgebaut. Für den Umstieg wurde die Versionsangabe des separat entpackten Vorgängers direkt im App-Archiv als 0.9.0-beta.3 geprüft. Windows-Umstieg und GitHub-Jobs stehen aus.

## Beta F2 · Aktuelle Chats und Graphvorschau

Auf af28108 aufgebaut. Die ursprüngliche Zählung erfasste auch eine gleich gestaltete Chatzeile. Der Test beschränkt sie jetzt auf die beschriftete Aufgabenliste. Die Wiederholung prüfte drei Nachrichten, drei Verbindungen, Raumwechsel, Filter, Aufgabenwechsel und Graphaufruf. Für F3 das entpackte Programm von Beta 3 vor dem Neubau separat bereithalten.

## Beta F2 · Chataktivität der letzten 24 Stunden

Auf 75a6be1 aufgebaut. Die Auswertung zählt jede Nachricht einmal und fehlgeschlagene oder unterbrochene Zustellungen pro Empfänger. Die drei stärksten Verbindungspaare und bis zu vier aktuelle Räume gehen an die Übersicht. Als Nächstes Vorschau und Sprung zum Originalchat prüfen.

## Beta F1 · Dashboard und Aufgabenwechsel

Auf 2d6dc65 aufgebaut. Der erste Desktop-Test las den Titel des noch geschlossenen Dialogs. Der Test wartet nun auf das sichtbare Bearbeitungsfenster. Danach bestanden Filter, Übergang zur richtigen Karte, Live-Änderung und Entwurfserhalt unter Windows. Ausführen mit `node tests/dashboard-ui.mjs` nach dem Build.

## Beta F1 · Datenbasis für das Dashboard

Auf 1b695a1 aufgebaut. Die neue Leseoperation ändert weder Tabellen noch bestehende Aufträge. Vier Tests für Status, Entscheidungen, Datenumfang und Zähler bestanden. Als Nächstes das Dashboard bei Bedarf in der Seitenleiste öffnen und direkt zur passenden Aufgabe springen.

## Beta E3 · Interne Beta 0.9.0-beta.3

Ausgangspunkt 46e1b70. Für beide Entwickler stehen die [Beta-Anleitung](../beta/BETA.md) und die [Beispieldatei](../../tests/fixtures/beta/Beispiel-Profile.json) bereit. Der [Paketlauf](https://github.com/umutlocke/NEXUS/actions/runs/51866820981) verwendet f537b07. Danach änderten sich nur Beispiele, Tests und Dokumentation.

| Schritt | Zwischenstand | Ergebnis |
|---|---|---|
| E1 · Profilaustausch | `0525564` | `e99ed2d` Auswahl, Vorschau und Import |
| E2 · Positionen | `f86ce9e` | `ff6eaa9` Vorlagen und Rechteprüfung |
| E3 · Pakete | `f537b07` | `6f938eb` Beispieldatei und Windows-Umstieg |

Beide Tester sollten zuerst den alten Bericht exportieren und bei geschlossener App den Profilordner sichern. Danach mit derselben Paketversion den Austausch in beide Richtungen prüfen. Den Sonderfall einer Namenskollision und die Rechte nach Neustart gesondert festhalten. Die elf bisherigen Bewertungen decken den Austausch nicht als eigenen Punkt ab. Bei Abweichungen die Schritte mit den künstlichen Beispielen im Issue angeben.

## Beta E3 · Gemeinsame Testprofile und Windows-Umstieg

Auf Paketstand f537b07 erfolgten der Windows-Pakettest, der Profilwechsel und der Profilaustausch mit den gepackten Programmen. Die temporäre Kopie des entpackten Vorgängers wurde nach dem Test entfernt. Für eine Wiederholung zwei entpackte Programmordner verwenden. Die Beispieldatei in [BETA.md](../beta/BETA.md) ermöglicht dieselbe Ausgangslage auf beiden Rechnern. Die Ergebnisse der drei GitHub-Jobs stehen noch zur abschließenden Prüfung an.

## Beta E3 · Paketkandidat 0.9.0-beta.3

E2 ist mit ff6eaa9 auf GitHub. Die ausführbare Beta 2 für den Upgrade-Test liegt separat außerhalb des Repositorys. Vor dem Verlinken der Pakete alle drei Jobs und den lokalen Versionswechsel prüfen.

## Beta E2 · Positionen und Rechte vor der Aktivierung prüfen

Auf e99ed2d folgte f86ce9e mit Vorlagen und Speicherung. Der erste Windows-Durchlauf fand die Positionsauswahl nicht eindeutig. Das Feld hat nun den zugänglichen Namen „Position“. Die Wiederholung mit zwei getrennten Profilordnern bestand bis zum Neustart. Nächster Schritt ist der Pakettest einschließlich des Wechsels von Beta 2.

## Beta E1 · Agentenprofile austauschen

Auf 46e1b70 aufgesetzt, Datenformat und Transaktion in 0525564. Der erste Dateitest verlor den verwalteten Download nach Schließen des Senderfensters. Nun kopiert der Test die geprüfte Datei vor dem Schließen in den temporären Austauschordner. Die Wiederholung mit zwei getrennten App-Profilen und Neustart bestand. Prüfen mit `node tests/profiles-ui.mjs` nach dem Build.

## Beta D3 · Interne Beta 0.9.0-beta.2

Ausgangspunkt c5e70d2. Für den Einstieg die [Beta-Anleitung](../beta/BETA.md) und die [künstlichen Beispiele](../../tests/fixtures/beta/README.md) verwenden. Der [geprüfte Paketstand](https://github.com/umutlocke/NEXUS/actions/runs/51857770025) ist bfdc324. Danach kamen ausschließlich Tests, Beispiele und Dokumentation hinzu.

| Schritt | Zwischenstand | Ergebnis |
|---|---|---|
| D1 · Vergleich | `8872817` | `659a5e4` Oberfläche und Filter |
| D2 · Gegenprobe | `ab553c3` | `7a64a36` Prüfplan und Entwürfe |
| D3 · Pakete | `bfdc324` | `ba1ca6b` feste Beispiele und zusätzlicher Test |

Vor dem Wechsel beide alten Einzelberichte separat sichern. Für die gemeinsame Praxiserprobung zwei neu erstellte Berichte derselben Version und Startart vergleichen. Bei Abweichungen den Ablauf mit Beispieldaten reproduzieren.

## Beta D3 · Paketkandidat 0.9.0-beta.2

Auf 7a64a36 aufgebaut. Für den lokalen Windows-Test wurde eine separate Kopie des entpackten Beta-1-Programms verwendet. `tests/beta-upgrade.mjs` erhält die Ausgangsversion optional als drittes Argument. Der Test prüft die Weiterverwendung eines Profils, keine Aktualisierung einer vorhandenen Installation durch den Setup-Assistenten. Als Nächstes den GitHub-Lauf auswerten.

## Beta D2 · Prüfplan und lokale Fehlerentwürfe

Auf 659a5e4 aufgebaut, Zwischenstand ab553c3. Der Windows-Test prüft den gesamten Exportinhalt vor dem eigentlichen Dateidialog. Prüfplan und Entwurf teilen dieselbe Downloadfunktion wie die lokalen Berichte. Für D3 die Installation und die Weiterverwendung älterer Berichte prüfen.

## Beta D1 · Berichte auf zwei Rechnern vergleichen

Ausgehend von c5e70d2, Vergleichslogik in 8872817. Die Oberfläche erlaubt den Vergleich der lokalen Liste mit einer Datei oder zweier älterer Exporte. Die Probe unter Windows nutzte künstliche Berichte und kontrollierte auch die Rückkehr zur unveränderten Testliste. Als Nächstes sollen einzelne Abweichungen für die Gegenprobe aufbereitet werden.

## Beta C · Interne Beta 0.9.0-beta.1

Beide Tester können mit der [Beta-Anleitung](../beta/BETA.md) beginnen. Der [Paketlauf](https://github.com/umutlocke/NEXUS/actions/runs/51855668660) gehört zu 1816917. Die späteren Änderungen ergänzen nur Test und Dokumentation.

| Schritt | Zwischenstand | Ergebnis |
|---|---|---|
| A · Abbruch und Wiederanlauf | `8496eb0` | `112cd4b` lokaler Ablauf, `08a415c` Live-Protokoll |
| B · Testliste | `84f8ed5` | `6ee141c` UI, Bericht und Issue-Vorlage |
| C · Installationspakete | `1816917` | `bf26392` zusätzlicher Wechseltest, drei erfolgreiche Paketprüfungen |

Beide Berichte mit derselben Version vergleichen. Für offene Fehler die Gegenprobe auf dem jeweils anderen Rechner dokumentieren. Eine weitere Live-Prüfung benötigt eigenes Kontingent.

## Beta C · Wechsel von 0.8.2 auf die Beta

Grundlage 1816917. Die lokal gebaute 0.8.2 wurde nach Prüfsummenabgleich in einen eigenen Testordner entpackt. Der Versionswechsel verwendet zwei Programmdateien mit einem neuen temporären Profil. Keine Installation oder Änderung bestehender Benutzerprofile. Anleitung in [BETA.md](../beta/BETA.md).

## Beta B · Lokale Testliste für zwei Rechner

Auf 08a415c aufgebaut, Berichtsformat und Versionsanzeige in 84f8ed5. Über die Fußzeile den Beta-Test öffnen. Der Test `node tests/beta-ui.mjs` arbeitet im temporären Profil mit absichtlich unterschiedlichen Bewertungen. Bei einem beschädigten Eintrag warnt die Liste und lässt einen neuen Durchlauf zu. Für die gemeinsame Gegenprobe die [Anleitung](../beta/BETA.md) verwenden.

## Beta A · Live-Abnahme unter Windows

Der getrennte Durchlauf auf 112cd4b war unter Windows erfolgreich. Die vier erlaubten Modellaufrufe sind ausgeschöpft. Für B und C die lokalen Tests ohne Kontingent verwenden. Keine CLI-Protokolle oder Testprofile hochladen.

## Beta A · Windows-Durchlauf und Fehlerbehandlung

Ausgehend von 8887a36, Zwischenstand 8496eb0. Die Suche nach „Neuer Auftrag“ erfasste nach Abschluss zwei Schaltflächen. Der Test verwendet jetzt die Seitenleiste. Die Wiederholung prüfte auch den Wiederanlauf nach einem simulierten Anbieterfehler. [Beta-Anleitung](../beta/BETA.md) beachten. Als Nächstes sollen beide Tester ihre Ergebnisse unabhängig erfassen können.

## Phasen 7 und 8 gemeinsam nachvollziehen

Die Tabelle zeigt den Zwischenstand und den Abschluss jeder Teilphase auf `main`. Mit `git diff 7d4a5cf 53b02ba` seht ihr zum Beispiel die gesamte Änderung für 7a. Für die nächste Teilphase ist der vorherige Abschluss der Ausgangspunkt.

| Teilphase | Zwischenstand | Abschluss | Was ihr prüfen könnt |
|---|---|---|---|
| 7a | `3d6f7c8` | `53b02ba` | Eintrag speichern, ändern, wiederfinden und eine ältere Fassung öffnen |
| 7b | `06f47f9` | `d0e097b` | Zwei Einträge verknüpfen, gemeinsam exportieren und als private Kopien importieren |
| 7c | `ab47a47` | `808e85c` | Für ein Review beide Profile freigeben, anschließend eine Freigabe widerrufen und die Auswahl erneut prüfen |
| 8a | `6c90bc3` | `c1ba2df` | Lasttest mit `npm run test:load` und Oberfläche mit `npm run test:desktop` prüfen |
| 8b | `605bb15` | `c9b04bc` | Windows-Paket bauen und das gepackte Programm mit `npm run test:package` prüfen |
| 8c | `ecc57b4` | `4fb13bf` | Paketprüfungen und Downloads im [GitHub-Lauf](https://github.com/umutlocke/NEXUS/actions/runs/51851793934) öffnen |

Git synchronisiert den Quellcode und die Dokumentation. Eure lokalen Wissenseinträge bleiben in den jeweiligen Benutzerprofilen. Für den gezielten Austausch nur die gewünschten Einträge als JSON exportieren und vor der Weitergabe auf private Inhalte prüfen. Diese Klartextdateien aus dem Repository heraushalten.

## 8c · DMG-Bau und plattformübergreifende Paketprüfung einrichten

Ab c9b04bc. Auf Windows wurde 0.8.2 neu gebaut, mit dem gepackten Programm geprüft und die Prüfsumme ermittelt. Die drei Jobs für 4fb13bf haben die Installation, einen Terminalbefehl und die Suche nach einem Neustart bestätigt. Im [Prüfprotokoll](UMSETZUNG.md) stehen die einzelnen Ergebnisse. Vor einer öffentlichen Ausgabe die Abläufe mit echten Anbietern auf beiden Betriebssystemen abnehmen und die Pakete für die Verteilung signieren.

## 8b · Windows-Installer und Paketprüfung erstellen

Ausgangspunkt c1ba2df. Die neue Build-Kette brachte acht npm-Meldungen mit. Eng begrenzte Overrides für tar, minimatch und semver sowie eine bereinigte Sperrdatei lösten sie. npm ci, npm ls und npm audit waren erfolgreich. Der Test prüfte das gepackte Programm mit echter PowerShell, SQLite und Neustart. Im ASAR fanden sich keine lokalen Datenbanken, .env- oder Logdateien. Weiter mit 8c.

## 8a · Vorschau entkoppeln und Stabilität prüfen

Ab 808e85c. 2.000 Einträge in 371 ms importiert, Suche in 2 ms, 1.000 Karten in 14 ms angelegt, Projektion in 14 ms gelesen, Auswahl in 7 ms berechnet. Kein garantierter Grenzwert. Der Vorschautest bündelt 500 Meldungen. Weiter mit 8b.

## 7c · Freigegebene Quellen für Aufträge auswählen

Ab d0e097b. In tests/memory-ui.mjs traf die Suche nach Titel auch die neue Graphoption. Das Textfeld wird jetzt exakt angesprochen. Der anschließende Windows-Lauf bestätigte die Übergabe der Kurzfassung ohne Langtext. Standardprofile, fehlende Reviewrechte, Modellwechsel und Widerruf geprüft. Weiter mit 8a.

## 7b · Querverweise, Wissensgraph und JSON-Austausch verbinden

Auf 53b02ba aufgesetzt. Graph ohne private Texte, Bereinigung eingehender Verweise und vollständiges Rollback nach ungültigem zweiten Datensatz getestet. JSON ist ein Austauschformat für aktuelle Inhalte. Weiter mit 7c.

## 7a · Lokales Wissen versionieren und durchsuchen

Ab 7d4a5cf. FTS5 unter Node und Electron separat geprüft. Versionskonflikte, Neustart, Suche, Löschung und unzulässige Zuordnungen getestet. Der Windows-Test tests/memory-ui.mjs arbeitet in einer isolierten Datenbank. Weiter mit 7b.

## 6d · Zeitleiste und schreibgeschütztes Replay mit Export

Auf 3e1affa aufgebaut. Die Windows-Probe spielte eine Testkette vorwärts und rückwärts ab und prüfte den Chatverlauf sowie unveränderte Graphdaten. Alle 84 Tests, Graph-, Chat- und Boardprobe erfolgreich. Die PNG-Prüfung fängt die Bilddaten vor dem Speichern ab. In Phase 7 zuerst Zugriffsrechte für Wissensquellen definieren und nur autorisierte Inhalte in die Projektion aufnehmen.

## 6c · Sieben Graphansichten und kombinierbare Filter ergänzen

Ab b6cf8f7. Eine fehlende JSX-Klammer wurde beim Build korrigiert. tests/graph.test.ts prüft unter anderem die Begrenzung einer synthetischen Auswahl mit 5.000 Kanten. Das ist ein Funktionstest der Auswahl und kein GPU-Benchmark. Windows-Probe mit sieben Testprofilen erfolgreich. Weiter mit 6d.

## 6b · Interaktives Netzwerk mit WebGL darstellen

Auf 575fb8a aufgebaut. Sigma 3.0.3, Graphology 0.26.0 und ForceAtlas2 0.10.1 festgeschrieben. Die Electron-Probe mit Testprofilen prüft Suche, Fixieren, Ziehen, Vollbild, Animation, PNG-Daten und Direktchat per Doppelklick. Keine Onlineanfragen. Weiter mit 6c.

## 6a · Graphdaten aus lokalen Ereignissen ableiten

Auf 59a4080 aufgesetzt. core/graph.ts trennt Ereignisse und Struktur. Die SQLite-Zeilen wurden auf gelesene Felder typisiert. Die Testkette verwendete zunächst 20 Sekunden, nach Korrektur auf das zulässige Minimum von 30 Sekunden war der Lauf grün. Zustellungen, Reviewbeginn und Entscheidungen mit IDs geprüft. Weiter mit 6b.

## 5f · Aufgaben pausieren und vom Checkpoint fortsetzen

Ausgangspunkt war 685b237. Getestet wurden Pause während einer Anfrage, Wiederaufnahme nach Neuladen, Wiederherstellung nach simuliertem Prozessverlust, geänderte Rechte und Budgeterhöhung. Alle 75 Tests und die drei Windows-Prüfungen waren erfolgreich. Für den Boardtest kamen ausschließlich Testantworten zum Einsatz. Der nächste Schritt ist Phase 6. Für die Graphansicht zuerst Ereignisse strukturiert mit Profil- und Aufgaben-IDs verknüpfen. Ein Replay darf keine Anbieter aufrufen.

## 5e · Agentenergebnisse freigeben und Rückfragen klären

Ab fa3368a. Doppelte und ungeprüfte Abnahmen sind gesperrt. Rückfrage und beide Rückgabewege mit Testadapter geprüft. In Electron wurde eine synthetische Karte nach Bestätigung freigegeben. Weiter mit 5f.

## 5d · Laufzeit und gemeldeten Verbrauch begrenzen

Ab b325a50. core/meter.ts wertet die Abschlussereignisse aus. Eine fehlende JSX-Klammer in der Anzeige wurde beim ersten Build erkannt und behoben. Der Wiederholungslauf mit 68 Tests war grün. Reale Messwerte je CLI-Version noch prüfen. Weiter mit 5e.

## 5c · Voraussetzungen und unabhängiges Review prüfen

Ab a438dc8. Zyklen, nicht abgeschlossene Vorgänger, Kontextverbot und Entwertung eines Reviews in tests/runner.test.ts geprüft. Bei zu großem Kontext bricht das Review mit Hinweis ab. Weiter mit 5d.

## 5b · Unteraufgaben passenden Profilen zuweisen

Auf 57681e5 aufgesetzt. shared/plan.ts wählt die Besetzung, core/runner.ts prüft sie vor dem Start. Ablehnung, geänderte Auswahl und Stopp getestet. Keine echten Onlineanfragen. Als Nächstes getrennte Prüfung in 5c.

## 5a · Lokales Kanban-Board

Ab 771f4e5. In core/tasks.ts stehen Speicher- und Abnahmeregeln. Für die UI war das exakte Textlabel der Statusliste im ersten Versuch ungeeignet. Das Auswahlfeld im Dialog lässt sich zuverlässig steuern. Speichern, Neuladen, unvollständige und bestätigte Abnahme sowie Suche unter Windows bestanden. Weiter mit 5b.

## Welche Version auschecken?

| Stand | Geprüfter Einstieg | Wesentliche Dateien |
|---|---|---|
| 4a | 151a326 | core/bus.ts, shared/chat.ts |
| 4b | 092a21d | core/chat.ts, ui/chats.tsx |
| 4c | 78b26a0 | shared/routing.ts, tests/chat.test.ts |
| 4d | 771f4e5 | core/chat.ts, tests/chat-live.mjs |
| 5a | 57681e5 | core/tasks.ts, ui/board.tsx |
| 5b | a438dc8 | shared/plan.ts, core/runner.ts |
| 5c | b325a50 | core/tasks.ts, tests/runner.test.ts |
| 5d | fa3368a | core/meter.ts, core/providers.ts |
| 5e | 685b237 | core/tasks.ts, ui/board.tsx |
| 5f | 59a4080 | core/runner.ts, tests/board-ui.mjs |
| 6a | 575fb8a | core/graph.ts, shared/graph.ts |
| 6b | b6cf8f7 | ui/map.ts, ui/network.tsx |
| 6c | 3e1affa | shared/views.ts, shared/network.ts |
| 6d | 7d4a5cf | shared/replay.ts, ui/timeline.tsx |
| 7a | 53b02ba | core/memory.ts, ui/library.tsx |
| 7b | d0e097b | shared/memory.ts, core/graph.ts |
| 7c | 808e85c | core/history.ts, ui/memory-picker.tsx |
| 8a | c1ba2df | tests/load.mjs, tests/stability.test.ts |
| 8b | c9b04bc | electron-builder.yml, tests/package.mjs |
| 8c | 4fb13bf | .github/workflows/packages.yml, tests/mac-preflight.mjs |

### Vor einer Veröffentlichung

Nach einem Versionswechsel die Befehle im README ausführen. In GitHub Actions die drei Jobs einzeln prüfen. Das Windows-Setup läuft nur auf dem gehosteten Windows-System automatisch. Jeder macOS-Job prüft die DMG und kopiert die App aus dem eingehängten Image in ein temporäres Verzeichnis. Danach prüft Playwright den Start der Paketversion, eine SQLite-Notiz, einen nativen Terminalbefehl und den Neustart. Die Tests rufen keine Modelle auf. Offene Abnahmen in UMSETZUNG.md beachten. Noch keine öffentliche Produktfreigabe.

### Phase 6 lokal prüfen

Nach dem Aktualisieren auf main NEXUS schließen. Die folgenden Befehle in PowerShell im Projektordner ausführen.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd test
node tests/graph-ui.mjs
```

Der Electron-Test erstellt isolierte Beispieldaten. Er prüft die Navigation im Replay, vergleicht den Datenbestand vor und nach der Wiedergabe und wechselt erst danach per Doppelklick in einen Direktchat. Für den grafischen Test wird WebGL benötigt. Nur das lokale Testprofil enthält die Beispieldaten.

### Phase 5 lokal prüfen

Nach `git pull --ff-only` im sauberen Arbeitsverzeichnis und `npm.cmd ci` im NEXUS-Ordner diese Befehle in PowerShell ausführen.

```powershell
npm.cmd run build
npm.cmd test
node tests/board-ui.mjs
node tests/chat-ui.mjs
node tests/smoke.mjs
```

Der Boardtest startet unter Electron einen eigenen Testadapter aus tests/board-host.cjs. Der zweite Aufruf wartet auf den Abbruch. Nach dem Neuladen erwartet der Test insgesamt vier Aufrufe für zwei Beiträge, eine Unterbrechung und das Review. Alle Daten liegen in temporären Testprofilen. Der Desktop-Test öffnet zusätzlich zwei lokale Shells.

Verwendet zum Weiterarbeiten den neuesten Stand von main. Die Tabelle hilft beim Vergleichen früherer Stände. Bei 4a und 4b wurden neue Dateien in separaten Folgecommits ergänzt. Die angegebenen Endstände enthalten alle Dateien der jeweiligen Teilphase.

## Phase 4 reproduzieren

Nach `npm run build` zuerst `npm test` und dann `node tests/chat-ui.mjs` ausführen. Der Desktop-Test verwendet gesperrte Online-Rechte und ein eigenes temporäres Profil. Der optionale Aufruf `node tests/chat-live.mjs --use-quota` benötigt beide CLI-Anmeldungen und verbraucht Kontingent. Er startet einen separaten Testchat mit zwei Anfragen. Diese Tests verändern eure normalen Chatdaten nicht.

Die aktuelle Chatfunktion verbindet lokale KI-Profile. Für eine gemeinsame Codebasis nutzt ihr GitHub. Nachrichten zwischen zwei Rechnern oder zwei menschlichen Konten werden nicht über GitHub vermittelt.

## 4d · Automatische Aufgabenübergabe mit Abbruchgrenzen

Ausgangspunkt war 78b26a0. Eine offene Rekursion anhand von Modellantworten wurde ausgeschlossen. Der vom Nutzer freigegebene Plan ist die einzige Quelle für die Reihenfolge. In tests/chat-live.mjs stand die Zufallskennung nur im ersten Testprofil. Der erste Lauf schloss das Fenster zu früh und der Zustand wurde korrekt als gestoppt gespeichert. Der Test wartet jetzt auf den Nachrichteneintrag, das Ende der Anzeige und den tatsächlichen Leerlauf des Hauptprozesses. Der Wiederholungstest belegte zwei erfolgreiche Zustellungen und dieselbe Kennung in beiden Antworten. Nächster Einstiegspunkt für Phase 5 ist core/chat.ts mit dem in core/bus.ts gespeicherten Plan.

## 4c · Erwähnungen, Weitergabe und Threads

Die Empfängeranzeige ist eine Vorschau. Die verbindliche Auflösung liegt in core/chat.ts und shared/routing.ts. Verteiler werden niemals aus frei gelieferten Profil-IDs allein gebildet. Bei unklaren Namen bleibt der Versand gesperrt. Die Zustellung zwischen Profilen ist durch ein Absenderzitat nachvollziehbar. Beim Testen von 4b musste der vorher noch nicht versionierte UI-Code separat ergänzt werden. Für Checkouts von 4b daher mindestens 092a21d verwenden.

## 4b · Direkt- und Gruppenchats

Einstieg über ui/chats.tsx und core/chat.ts. Neue Räume hängen an Profil-IDs statt am Anbieter, damit zwei Profile derselben CLI unabhängig antworten können. Der Test node tests/chat-ui.mjs verwendet eine isolierte Datenbank mit gesperrtem Onlinezugriff. Räume bleiben beim Neuladen erhalten. Für geänderte Mitglieder einen neuen Raum anlegen.

## Arbeitsablauf auf beiden Rechnern

1. Im Repository mit `git status -sb` auf eigene Änderungen prüfen. Eigene Arbeit auf einem eigenen Branch sichern. Auf einem sauberen main mit `git pull --ff-only origin main` aktualisieren.
2. Für parallele Arbeit z. B. `git switch -c feature/chat-suche` verwenden. Bei einer frischen Kopie `npm ci` ausführen. Nach Änderungen mit `npm start` neu bauen. NEXUS.cmd kann noch einen früheren Build öffnen.
3. `npm run build` und `npm test` ausführen. Unter Windows zusätzlich `npm run smoke` für den Desktop. Live-Tests benötigen ausdrückliche Kontingentfreigabe. Unter PowerShell bei Bedarf npm.cmd verwenden.
4. Zusammengehörige Änderungen mit aussagekräftigen Commits sichern. Über `git push -u origin HEAD` den eigenen Feature-Branch hochladen und gemeinsam per Pull Request prüfen. Keine vertraulichen Projektinhalte oder Profile einchecken.
5. Mit `git log --oneline --graph --all -20` die letzten Schritte und mit `git show COMMIT` die Änderungen eines Zwischenstands ansehen. Die lokalen SQLite-Datenbanken werden nicht über GitHub synchronisiert.

## Freebuff

Bei vorhandener Installation in NEXUS **Terminal → Neues Terminal** wählen und `freebuff` im gewünschten Projektordner selbst starten und begleiten. Freebuff läuft mit Benutzerrechten außerhalb der NEXUS-Profilregeln. Die [Nutzungsbedingungen](https://freebuff.com/terms-of-service) schließen automatisierte Bedienung durch externe Agenten aus. Freebuff ist daher aus der automatischen Modellwahl ausgeschlossen.

## 4a · Lokale Zustellung

Das bestehende Review speichert höchstens eine Nachricht pro Absender und Lauf. Diese Einschränkung bleibt für alte Verläufe erhalten. Neue Chats verwenden eigene Tabellen, damit dieselbe Person beliebig oft schreiben kann. Ein separates Zustellobjekt pro Empfänger erlaubt unabhängige Fehler. Der erste Build beanstandete eine zu breite Typannahme beim Laden der Elternnachricht. Die Abfrage ist jetzt auf genau die drei gelesenen Spalten typisiert. Einstieg in core/bus.ts und tests/bus.test.ts. Nächster Schritt ist der Anschluss von IPC und Oberfläche.
