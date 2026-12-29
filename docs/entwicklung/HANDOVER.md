# Übergabe für die gemeinsame Entwicklung

## Privates NEXUS-Chatarchiv

Basis a2669ba. Lokaler Chatimport und Aufgabenverknüpfungen auf codex/obsidian-chats. Build und 370 Tests bestanden. Windows-Aufgabe und Wiki-Verweise geprüft. Freebuff benötigt einen bereitgestellten Export. Bei Änderungen der lokalen Sitzungsformate den Parser erneut prüfen. Keine Gesprächsinhalte im Repository.

## Obsidian · Automatischer GitHub-Abgleich

Ab 0f908d6 liest vault-sync.mjs die GitHub-Branches über einen separaten lokalen Git-Speicher. Geänderte Branchspitzen erhalten Dokumentation, Chronik und Links im Vault. GitHub-Status.md zeigt den Überblick. Build und 368 Tests bestanden. Windows-Aufgabe bei Anmeldung und alle 15 Minuten erfolgreich getestet. Keine Übertragung lokaler Notizen. Für weitere Rechner den Abgleich separat einrichten.

## Obsidian · Lokale Projektnotizen

Basis bf5146a. Separater Branch codex/obsidian mit lokalem Export der Dokumentation und verknüpfter Git-Chronik. Einzelne geprüfte Notizausschnitte für lokale Direktaufträge. Build, 367 Tests und tests/vault-ui.mjs bestanden. Keine echten Modellaufrufe. Anleitung in README.md. Vor Integration mit parallel bearbeiteten Dateien abgleichen. Die geräteübergreifende Synchronisierung bleibt offen.

## J06 · Git-Tests unter Windows beschleunigen

Zusammengeführt mit M06 (30a831e) und D1b (4828aea). core/git.ts ist unverändert. Für neue Git-Tests `remoteFixture()` in tests/clone.test.ts sowie `init()` und `branched()` in tests/git.test.ts verwenden. Sie kopieren fertige Repositories. Zeitlimits nicht für ganze Dateien erhöhen.

**Für J07 (Branch freebuff/j07-push, Stand 97caa6b):**

- Die neuen Tests in tests/clone.test.ts lassen sich ohne Konflikt übernehmen. Mit dem J07-Code und der neuen Vorlage geprüft.
- J07 ändert ebenfalls `descends` in core/processes.ts. Beim Zusammenführen die Fassung von main behalten. Die J07-Fassung rundet auch unter Windows ab, wo die Startzeit genau ist, und schwächt dort den Schutz wiederverwendeter IDs. Unter Linux lag `ps` in 2 von 20 Fällen mehr als eine Sekunde zurück, das Abrunden allein reicht dafür nicht.
- J07 verschiebt Teile von core/git.ts nach core/git-remote.ts. Dabei die Prüfungen aus M06 (`inspect`, `requireInside`, `gitProgram`) erhalten.

**Vorschlag, nicht umgesetzt:** `syncState` startet je Aufruf vier Prozesse, `fetch` und `pull` rufen es mehrfach auf. Weniger Aufrufe würden auch die App unter Windows beschleunigen. Erst nach J07 angehen.

## M05 · Übrig gebliebene Prozesse auf macOS erkennen

Geändert sind `descends` in core/processes.ts, tests/processes.test.ts und tests/emergency-ui.mjs. Der Schutz setzt voraus, dass jeder Aufruf von `processes.spawn` außerhalb von Windows `detached` setzt. Oberflächentests müssen native Rückfragen selbst beantworten, sonst hängen sie.

## D1b · Lange Chats ohne Verzögerung

Mit M05 (973d799) und M06 (30a831e) zusammengeführt, keine Konflikte. Geändert sind ui/chats.tsx, ui/manual.tsx, die Auftragsliste in ui/app.tsx und neu ui/letters.tsx. Dateien von J07 und J08 sind nicht betroffen.

Wer den Chat erweitert: `Letters` ist mit `memo` abgeschirmt. Aktionen laufen über die Referenz `actions`, sonst zeichnet jedes Zeichen im Eingabefeld die Liste neu. Der vollständige Verlauf ist nur noch über `readRoom` verfügbar und nicht mehr im Zustand von `Chats`.

Gefundene Fehler im eigenen Entwurf: Wer schneller scrollte als nachgeladen wurde, galt am Ende des geladenen Teils als „am Ende“ und sprang. letters-ui deckt das ab. Bei Messungen beachten: Ein verstecktes Fenster zeichnet nur etwa einmal je Sekunde. Das verfälschte Zeiten um bis zu eine Sekunde. tests/stress/ui.mjs zeigt das Fenster deshalb außerhalb des Bildschirms.

## M06 · Manipulierte Inhalte

Basis 973d799. Neu sind core/git-program.ts und shared/text.ts. Schema und IPC-Kanäle sind unverändert.

- Neue Git-Aktionen beginnen mit `inspect(root, …)`. `'writes'` angeben, wenn Git Dateien in den Index oder Arbeitsbaum schreibt, `'network'` bei Verbindungen. Git nie über den bloßen Namen `git` starten, sondern über `gitProgram`.
- Neue Namen, die in Freigaben erscheinen, mit `clearName` prüfen. Neue Importe mit `clearText`. Texte in nativen Dialogen durch `plain` führen.
- Neue Auslöser oder Sichten in der Datenbank erkennt die Sicherungsprüfung selbst, solange `History` sie anlegt. Wer einen Auslöser später ändert oder entfernt, muss ältere Fassungen in core/backup.ts weiter zulassen.
- K03, K04, K05: Antworten fremder Dienste mit Obergrenze lesen, siehe `limited` in core/local.ts.
- Werkzeuge und MCP: Eine Modellantwort darf nie selbst eine Freigabe sein. Neue Wege in tests/hostile-ui.mjs ergänzen.

Offen für die Verantwortlichen ist, ob Projekte mit Git LFS eine ausdrückliche Freigabe je Projekt erhalten sollen. Als Nächstes folgt M07.

Die Übergabe der Testzeitlimits ist abgeschlossen. Ergebnis unter J06.

## M04b · Löschtest unter Windows in GitHub Actions

Basis 973d799. Geändert ist nur tests/retention.test.ts. Größere Testdaten in einer Transaktion anlegen, da jeder einzelne Schreibvorgang auf den Windows-Rechnern von GitHub ein Vielfaches kostet.

Actions startet nur bei Änderungen an den in packages.yml genannten Dateien. Dieser Commit löst keinen Lauf aus. Den nächsten Lauf auf den Löschtest prüfen oder den Workflow von Hand starten. Zwei weitere Fehler aus Lauf 19 stehen in UMSETZUNG.md und sind nicht behoben.

## M05 · Globaler Notstopp

Basis 72ec82b. core/processes.ts hält Sperre und Prozessverzeichnis.

- Neue Programme nur über `processes.spawn` starten, sonst erfasst der Notstopp sie nicht. Das gilt besonders für Werkzeuge, MCP und weitere Adapter.
- Netzaufrufe ohne eigenen Prozess (K03, K04) laufen über `Providers.invoke` und prüfen dort `processes.guard()`. Das Abbruchsignal weiterreichen.
- Neue IPC-Kanäle, die Arbeit starten, in `starting` in core/main.ts eintragen.
- M07: `signal.reason === 'halt'` kennzeichnet den Notstopp. Eine spätere automatische Wiederaufnahme darf solche Arbeit nicht von selbst starten und muss vor jedem Start `guard()` aufrufen.

Als Nächstes folgt M06.

## D1a · Chatverlauf in Ausschnitten lesen

Basis 7889220. Neu sind `window` in core/bus.ts, der Kanal `read-window` und tests/window.test.ts. In core/main.ts kam nur eine Zeile hinzu, damit M05, J07 und J08 kaum berührt werden. Schema unverändert. Bezugspunkte sind Nachrichten-IDs und keine Zeilennummern, weil das Löschen von Verläufen die Datenbank neu aufbaut. Weiter mit D1b in ui/chats.tsx.

## M08a · Belastungstests und erster Stabilitätsbericht

Basis 72ec82b. Nur neue Dateien unter `tests/stress/`, das Skript `test:stress` und Dokumentation. Die Tests laufen nicht in `npm test`. Der [Bericht](../reviews/M08-STABILITAET.md) nennt die Befunde D1 bis D5 mit Empfehlungen. Nächster Schritt für M08 ist D1 in ui/chats.tsx, danach D2. Vorher mit allen abstimmen, die am Chat arbeiten.

Beim Schreiben weiterer Fenstertests beachten: Unter Windows ist `app.process()` von Playwright nur die Shell um Electron. Für einen Absturz die Prozess-ID aus `app.evaluate(() => process.pid)` beenden. `waitForSelector` und `waitForFunction` können Elementverweise halten und ein Speicherleck vortäuschen. Lokale Modelldienste nutzen feste Ports, der Test leitet `fetch` deshalb auf einen eigenen Server um und erreicht nie ein echtes Ollama.

## M04b · Aufbewahrung, Löschung und Exportregeln

Basis af55618. core/retention.ts wählt und löscht in einer Transaktion. Neue Tabellen mit Bezug auf Aufträge, Chats oder Aufgaben dort in Auswahl und Löschreihenfolge ergänzen, sonst verhindert der Fremdschlüssel das Löschen oder es bleiben Inhalte zurück. Das gilt besonders für J12 und K07. Nach dem Löschen läuft `VACUUM`. Zeilennummern (`rowid`) können sich dabei ändern, ihre Reihenfolge nicht. Deshalb keine `rowid` als dauerhafte Referenz speichern.

Eine automatische Löschfrist gibt es bewusst nicht. Sie wäre eine Entscheidung der Verantwortlichen. Als Nächstes folgt M05.

## M04a · API-Schlüssel im Systemspeicher

Basis b94a94f. **Schnittstelle für K03 und K04:** `history.secrets(...)` wird in core/main.ts einmal erzeugt. Ein Adapter erreicht den Schlüssel nur über

```ts
await secrets.use('openai', (key) => fetch(url, { headers: { Authorization: 'Bearer ' + key }, redirect: 'error', signal }))
```

- `use` bricht vor dem Aufruf ab, wenn der Speicher gesperrt, die Datei defekt oder kein Schlüssel hinterlegt ist. Den vollständigen Abruf samt Lesen des Datenstroms innerhalb von `use` ausführen, damit auch späte Fehler bereinigt werden.
- Den Schlüssel nicht zurückgeben, nicht in Feldern halten und nicht an `command` oder Umgebungsvariablen weiterreichen.
- `secrets.list()` liefert den Zustand für die Verbindungsprüfung. `hinterlegt` heißt nur, dass die Datei vorhanden ist, nicht dass der Anbieter den Schlüssel akzeptiert.
- `connections.api.enabled` bleibt `false`, bis K03 die ausdrückliche Aktivierung umsetzt.
- K05 braucht eine Bindung an die Zieladresse. Dafür `slot` erweitern und das Ziel in den verschlüsselten Inhalt aufnehmen, so wie heute den Anbieter.

Neue Exporte über `saveText` in ui/beta-download.ts oder `safeExport` führen. Zwischenablage und `safeStorage` sind in Electron 45 asynchron, die synchronen Varianten von `safeStorage` sind veraltet.

## M03c · Profilsicherung in der App bedienen

Basis a18dc69. K13a hat die Schemaversion bereits auf 2 erhöht, der Desktop-Test liest die Nummer deshalb aus core/schema.ts. Der Kanal `profile-backup` nimmt nur `save`, `verify` oder `restore` an. Pfade wählt allein der Hauptprozess über native Dialoge. Während eines Auftrags ist der Bereich gesperrt. NEXUS wechselt nach dem Zurückspielen nicht selbst das Profil, sondern zeigt den Startparameter `--user-data-dir`. Ein dauerhafter Wechsel des aktiven Profils ist nicht vorgesehen und wäre eine eigene Entscheidung.

Ein erster Testweg schloss das Fenster mit `window.close()` aus der Oberfläche. Das umgeht das Schließereignis und hinterließ eine Sicherung ohne Manifest, die NEXUS später abweist. Die App nutzt diesen Weg nicht, der Test schließt jetzt wie die Titelleiste.

J12 kann auf M03 aufbauen: Schemaänderung in core/history.ts innerhalb der Transaktion ergänzen, `schema` erhöhen und tests/schema.test.ts erweitern. Als Nächstes folgt M04. K03 wartet darauf.

## K15a · Modellwechsel im bestehenden Profil

Ab 8387ac6 zeigt der Editor Empfänger und Verfügbarkeit, verlangt Bestätigung und bietet eine Rücknahme des letzten Wechsels im selben Verwaltungsfenster. Profil-ID und Aufgabenzuordnung bleiben erhalten. Folgefragen mit geänderter Modellkennung werden auch im Hauptprozess gesperrt. Build, 313 Tests, capabilities-ui und profiles-ui bestanden. Keine Modellaufträge. Dauerhafte Wechselhistorie, Kontowechsel und umfassende Freigaben für Wissen und Chats folgen nach K07 und L02.

## K13a · Modellbewertung im Leitstand

Ab ae4d7b3 zeigt der Leitstand je Kennung, Quelle und Zeitraum die Fallzahlen, Laufzeiten, Fehler und Abbrüche sowie getrennte manuelle Tests, Korrekturen und Urteile. Schema 2 mit lokaler Sicherung vor Upgrade. Build und 312 Tests bestanden. usage-ui nach Präzisierung der Überschrift bestanden. Ohne Live-Aufträge. Offen bleiben bestätigte Modellversionen bei Aliasen und belastbare Vergleichsschwellen. Kein Ranking oder automatisches Routing.

## K06a · Erweiterbare Verbindungsprüfung

Ab 474c7d2 prüft NEXUS registrierte Anbieter mit isolierten Fehlern und Zeitlimit. Verbindungen bietet eine freiwillige npm-Prüfung für Gemini. Build, 311 Tests und capabilities-ui bestanden. Keine Modellaufrufe. Gemini bleibt bis zur Prüfung der Werkzeug- und Kontogrenzen deaktiviert. OpenRouter nach M04/K05 prüfen. Details in SECURITY.md.

## M03b · Profil sichern, prüfen und getrennt wiederherstellen

Basis 99e2e10. core/backup.ts enthält `saveProfile`, `verifyProfile`, `restoreProfile` und `backupBeforeUpgrade`. Die Sicherung vor dem Upgrade greift nur, wenn `schema` in core/schema.ts steigt. Neue Tabellen über `CREATE TABLE IF NOT EXISTS` sind automatisch enthalten, `model_calls` und `usage_rules` damit auch. Schlägt die Sicherung vor dem Upgrade fehl, startet NEXUS nicht und zeigt den Grund. Das Profil bleibt dann unverändert. Dies betrifft auch ein bereits beschädigtes Altprofil. Als Nächstes folgt M03c mit den IPC-Aufrufen und der Bedienung.

## Integration K02c und M03a

400633c und 9612f0d zusammengeführt. Beide Einträge in Änderungsprotokoll, Umsetzung und Übergabe erhalten. Verbrauch und Regeln werden gemeinsam mit dem Profilschema eingerichtet.

Build, 294 Tests in 37 Dateien und der Windows-Leitstandtest mit erneutem Öffnen des Profils bestanden. K03 benötigt M04. M03b kann Sicherung und Wiederherstellung einschließlich Verbrauchsregeln prüfen.

## K02c · Verbrauch und Grenzen im Leitstand

Ab fd90b22 zeigt der Leitstand Summen, fehlende Werte und die jüngsten 50 Modellversuche im gewählten Zeitraum. Regeln gelten für das lokale Profil. Frühere Kartenzähler bleiben separat sichtbar. Keine rückwirkende Erfassung oder kalenderbezogene Reservierung.

Build und 291 Tests bestanden. Windows-Tests usage-ui, dashboard-ui, board-ui und chat-ui bestanden. Den Projektfilter im Test nach dem ersten Timeout über seine Bedienelementrolle ausgewählt. Speicherung, Neuladen und erneutes Öffnen des Testprofils geprüft. Keine Live-Aufträge oder Installation. K03 setzt M04 voraus. Nächste Abstimmung mit Claude zur Schlüsselverwaltung M04. Die Tests erzeugen ausschließlich künstliche Verbrauchsdaten.

## M03a · Schemaversion und Migration in einer Transaktion

Basis fd90b22. `History` öffnet eine Transaktion, prüft die Schemaversion, richtet alle Speichermodule ein und schließt erst danach ab. Neue Module gehören deshalb innerhalb des `try`-Blocks vor `PRAGMA user_version`. Sie dürfen dort kein eigenes `BEGIN` verwenden, sondern `SAVEPOINT` wie core/roster.ts. Wer gespeicherte Tabellen oder Daten ändert, erhöht `schema` in core/schema.ts.

Mit K02a und K02b zusammengeführt: `UsageLog` wird in derselben Transaktion eingerichtet, der Profiltest prüft `model_calls` mit. M03 entsteht in einem eigenen Worktree. Beim ersten Versuch im gemeinsamen Ordner trafen beide Änderungen in core/history.ts aufeinander. Die eigenen Zeilen wurden dort entfernt, der K02-Stand blieb erhalten.

## K02b · Grenzen vor jedem Aufruf

Ab a06573d gelten lokal kombinierbare Regeln pro Auftrag, Projekt und Zeitfenster. Fehlende Messwerte bei aktivem Limit stoppen weitere Starts. Pausierte Aufgaben behalten ihren Fortschritt. Bereits laufende Aufrufe können die Grenze überschreiten.

Build und 291 Tests bestanden, einschließlich Neustart, Projekttrennung, Zeitfenster, Chatpause und Wiederaufnahme. Keine Live-Aufträge. Weiter mit K02c im Leitstand. Für M03 zusätzlich usage_rules berücksichtigen.

## K02a · Verbrauch je Adapterversuch

Ab 12ff2da erfasst das lokale Profil Direktaufträge, Prüfungen, Chatziele, Übergaben, Aufgaben, Abstimmungen, Erhöhungen und Dateivorschläge. Wiederholungen zählen separat. Frühere Läufe werden nicht nachgetragen.

Build und 285 Tests bestanden. Nach einer Überschneidung mit paralleler Schemaarbeit nur die drei eigenen History-Zeilen übernommen. Falsche Review-Erwartung korrigiert und den Pausentest mit dem zweiten Aufruf synchronisiert. Keine Live-Aufträge. Weiter mit K02b für Grenzen. Die Tabelle model_calls bei M03 in Profiltests einbeziehen.

## K01b · Verbindungen und Modellwahl

Ab 1b7aed6 zeigt Verbindungen die Funktionen aller vier Adapter. Die Modellwahl sperrt unpassende Optionen. Der Windows-Test prüft eine ältere Modellkennung vor und nach dem Aktualisieren, lokale Grenzen und die Darstellung bei 930 × 660.

Build und 282 Tests in 35 Dateien bestanden. Unter Windows bestanden außerdem capabilities-ui, board-ui, beta5-ui und smoke einschließlich Terminal. Keine Live-Modellaufrufe und kein neues Installationspaket. Weiter mit K02 für vollständige Verbrauchsdaten. Freebuff kann J07 und Claude M03 unabhängig beginnen.

## K01a · Anbieter erkennen

Ab 5e37ded nutzen Planung, Vorschläge und CLI-Start ein gemeinsames Fähigkeitsprofil. Ein Typfehler im ersten Build führte zur ausdrücklichen Trennung lokaler Schalter von CLI-Textwerten.

Build und 282 Tests bestanden. Über die NEXUS-Suche trotz fehlender direkter Shell-Befehle geprüft. Codex 0.180.0 nennt high als Beispiel, Claude 2.1.332 nennt low, medium, high im unterstützten Bereich. Kein Modellauftrag, keine Garantie für einzelne Kontomodelle. Weiter mit K01b zur Anzeige und Sperre in der Oberfläche.

## Planung K13 bis K15 und Aufgabenverteilung

Ab 7fd0110 sind Modellbewertung, Monatsbudgets und Modellwechsel im Mitarbeiterprofil geplant. Eigene Auftragsdateien unter docs/ki-agenten verweisen auf die gemeinsame Arbeitsliste.

Build und 278 Tests bestanden. Keine Modellaufrufe. Weiter mit K01. Freebuff beginnt bei J07, Claude bei M03.

## Windows · Codex nach einem Store-Update

Basis dc107f3. 340616d enthält bereits die automatische Paketsuche. Bleibt ein älterer Store-Ordner im geerbten Suchpfad gültig, hat jetzt die aktuelle Registrierung Vorrang. Ein eigener absoluter Pfad und normale CLI-Installationen bleiben vorrangig. Der erste Pakettest las den Zwischenstatus während des Starts. Der Test wartet jetzt auf die sichtbare Statusanzeige. Die gepackte und die installierte EXE zeigten beim Start und nach manueller Aktualisierung jeweils ChatGPT. Keine Modellaufrufe. Ein echter nächster Store-Versionswechsel steht naturgemäß noch aus.

## Pull Request #1 · Workbench und Speicherverbrauch

Basis eb15899, Beitrag von brkstm aus 8b4823d. Der Upload geht von f53e7ed aus. Elf Pfade kollidierten mit späteren Änderungen. Die Workbench war bereits über 693f435 integriert. Die zusätzlichen Dateien im Stamm wurden mit [WORKBENCH.md](WORKBENCH.md) und [RAM.md](RAM.md) abgeglichen. Die Unterlagen bleiben unter `docs/entwicklung`, die Beta-Anleitung unter `docs/beta`. Der Start ohne festgeschriebenen Store-Pfad, die Git-Funktionen bis J06 und der einmalige Eintrag für `test:ram` bleiben erhalten. Die Erklärung der Lesezugriffe wurde in SECURITY.md ergänzt.

## J06 · Fetch und Pull

Basis 278a434 (N01 nach T4b, einschließlich CLI-Vertrag, Delegationsrecht, Codex-Lesezugriffssperre und Bestätigung ohne Profil). Der Remote-Stand wurde über GitHub geladen und in den Arbeitsordner übernommen; N01 und T4b bleiben erhalten. core/git.ts ergänzt syncInfo, fetch und pull. syncInfo liest Branch, Remote, Upstream und Abweichung ohne Netz; fetch und pull sind an Projects.requireWrite gebunden, während Klon oder Agentenauftrag gesperrt und je Repository serialisiert. Netzbefehle nutzen die Systemanmeldung (globale Konfiguration, GIT_TERMINAL_PROMPT=0), nur HTTPS, SSH und lokale Pfade, ohne Tags, Submodule oder Aufräumen, ohne Hooks und Wartung, mit 120-s-Limit. pull führt fetch aus, prüft sauberen Stand und unveränderten Branch/HEAD, zählt Commits mit rev-list --count und übernimmt nur bei ahead=0 und behind>0 per merge --ff-only --no-edit --no-verify --no-autostash --no-overwrite-ignore. Divergenz, ungesicherte Änderungen, ignorierte Kollisionen, losgelöster Stand und fehlender Upstream stoppen ohne Verlust. Die Oberfläche zeigt vor jedem Abruf Remote, Upstream und Abweichung, bietet Abrufen und Fast-forward getrennt an und setzt nach Fast-forward Editor, Diff, Index- und Commit-Zustand zurück.

Fehlversuch: npm ci scheiterte im nativen node-pty-Build (node-gyp/tar: extract needs input or file). Für Build und Tests wurde npm ci --ignore-scripts verwendet; Electron und Xvfb wurden nur temporär außerhalb des Repos für tests/project-ui.mjs bereitgestellt. Build und 277 Tests in 34 Dateien bestanden, davon 45 Git-Tests (6 neue zu J06). tests/project-ui.mjs lief unter Xvfb vollständig durch, einschließlich abgewiesener gitFetch/gitPull vor Freigabe, Anzeige mit unerreichbarem Remote ohne Netz, Abrufen mit ↑0 ↓1, Fast-forward mit Dateiankunft erst nach Bestätigung und Divergenz mit deaktiviertem Button und erhaltenem Stand. Keine Modell- oder Live-Aufrufe; Tests nutzen nur lokale Bare-Repositories. Offen: Mehrfachprüfung R7 unter macOS; R7 bleibt teilweise. Nächster Schritt: J07 (Push).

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

Ältere Einträge ab Beta I4 stehen im [Übergabearchiv](HANDOVER-ARCHIV.md), darunter „Welche Version auschecken?“, „Arbeitsablauf auf beiden Rechnern“ und „Freebuff“.
