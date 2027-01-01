# Umsetzungsprotokoll

## Bereitschaft der Beta 8

Stand 02.01.2027: Die Upgrade-Matrix mit Schema 10 ist unter Windows mit 20 Ausgangsständen bestanden. Nachweise, offene Entscheidungen und Risiken stehen im [Bereitschaftsbericht](../reviews/BETA8-BEREITSCHAFT.md).

## Zweite Gesamtintegration · Etappe 19 · Startseite, Updates und Werkzeugkern

Stand vom 01.01.2027. Übernommen sind `claude/n03-n05-release-integration` (6593081) mit N03a, N04a und N05a bis N05c sowie `codex/k12-werkzeuge` (bc8a68c) mit K12a. Schema 10 bleibt, keine neue Abhängigkeit. Neu sind die Kanäle `releasePage`, `update-app` und `restartApp`. K12a hat noch keine Oberfläche. Prüfergebnisse stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md), Einzelheiten in der [Übergabe](../uebergaben/N03-N05-INTEGRATION.md).

## Zweite Gesamtintegration · Etappe 18 · Lokale KI und Prozesssicherheit

Stand vom 01.01.2027. Übernommen sind `claude/lokale-ki-fehler` (747dd61), `claude/local-ai-benchmark` (6142684) und `claude/m05b-prozesssicherheit` (9bb223a). Kein neues Schema, kein neuer IPC-Kanal, keine neue Abhängigkeit. Prüfergebnisse stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md), Einzelheiten in den Übergaben [M05b](../uebergaben/M05B.md) und [Lokale KI](../uebergaben/LOKALE-KI-FEHLER.md).

## Zweite Gesamtintegration · Etappe 17 · Terminalverwaltung

Stand vom 01.01.2027. Übernommen ist `freebuff/l07a-terminal` (2b94d1e). Kein neues Schema und kein neuer IPC-Kanal. `terminal` nimmt beim Öffnen zusätzlich eine Projektkennung an. Vollbild aus L07 fehlt noch. Prüfergebnisse stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md).

## Zweite Gesamtintegration · Etappe 16 · Sicherung der Skills

Stand vom 01.01.2027. Übernommen ist `freebuff/j11d-skill-backup` (e270482). Das Format der Sicherung bleibt 2, das Schema 10. Prüfergebnisse stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md).

## Zweite Gesamtintegration · Etappe 15 · Skills, Austausch und Projektgedächtnis

Stand vom 01.01.2027. Übernommen ist `freebuff/j11c-backup` (267698a) mit K10, K11, J11, J11b, J11c und OB03. Das Profil verwendet **Schema 10**, die nächste freie Nummer ist 11. Sicherungen haben Format 2, Format 1 bleibt lesbar. Neu sind 14 IPC-Kanäle für Skills und Austausch. Prüfergebnisse stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md).

## Zweite Gesamtintegration · Etappe 14 · L05b Nachrichtenverwaltung

Stand vom 01.01.2027. Übernommen ist `claude/l05b-nachrichtenverwaltung` (41b3a45). Schema 9 bleibt. Neu sind zwei lesende IPC-Kanäle, `pinned-letters` und `find-letters`. Prüfergebnisse stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md), Einzelheiten in der [Übergabe](../uebergaben/L05.md).

## Zweite Gesamtintegration · Etappe 13 · Beta-Upgrade

Stand vom 01.01.2027. Übernommen ist `claude/k09c-upgrade-sicherheit` (e05bf6e), darin enthalten `claude/beta-upgrade-abnahme` (e064266) mit U2 und U3. Das Profil verwendet **Schema 9**, die nächste freie Nummer ist 10. Das Format der Sicherung bleibt. Neu sind `npm run test:upgrade` und `npm run test:fallback`. Prüfergebnisse stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md), Einzelheiten in den Übergaben [Beta-Upgrade](../uebergaben/BETA-UPGRADE.md) und [K09c](../uebergaben/K09C-UPGRADE.md).

## Zweite Gesamtintegration · Etappe 12 · L05a

Stand vom 01.01.2027. Übernommen ist `claude/l05a-nachrichten` (ba5a929). Kein neues Schema, kein neuer Kanal, keine neue Abhängigkeit. Prüfergebnisse stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md), Einzelheiten in der [Übergabe](../uebergaben/L05.md).

## Zweite Gesamtintegration · Etappe 11 · M08

Stand vom 01.01.2027. Übernommen ist `claude/m08e-abschlussmessung` (09d2b79) mit allen Teilphasen von M08. Kein neues Schema, keine neue Abhängigkeit. Prüfergebnisse stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md), Messwerte im [Stabilitätsbericht](../reviews/M08-STABILITAET.md), Einzelheiten in der [Übergabe](../uebergaben/M08.md).

## Zweite Gesamtintegration · Etappe 10 · Lokale Modelle

Stand vom 01.01.2027. Übernommen ist `freebuff/local-routing-integration` (92a83fe). Der Branch enthält bereits `freebuff/local-model-timeouts`, `freebuff/local-model-discovery` sowie K08 und K09, die deshalb nicht einzeln übernommen werden. Kein neues Schema. Prüfergebnisse stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md), Einzelheiten in den Übergaben [Zeitlimits](../uebergaben/LOCAL-TIMEOUTS.md), [Modellkennungen](../uebergaben/LOCAL-MODELS.md) und [Routing](../uebergaben/LOCAL-ROUTING.md).

## Zweite Gesamtintegration · Etappe 9 · K08 und K09

Stand vom 01.01.2027. Übernommen ist `codex/k09-ersatz` (7a71984) einschließlich `codex/k08-modellwahl` (194244d), ohne neues Schema. Prüfergebnisse stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md), Einzelheiten in den Übergaben [K08](../uebergaben/K08.md) und [K09](../uebergaben/K09.md).

## Zweite Gesamtintegration · Etappe 8 · K06 und K07

Stand vom 01.01.2027. Übernommen sind `codex/k06-anbieter` (88d3dd2) und `codex/k07-sitzungen` (819a41a), ohne neues Schema. Prüfergebnisse stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md), Einzelheiten in den Übergaben [K06](../uebergaben/K06.md) und [K07](../uebergaben/K07.md).

## Tests an der Zeitgrenze

Stand vom 01.01.2027. Langsame Git-Tests haben jetzt Abstand zum Zeitlimit. Zeitlimits und Prüfungen sind unverändert. Messwerte und die gefundene Windows-Störung stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md).

## Zweite Gesamtintegration · Etappe 7 · K05

Stand vom 31.12.2026. Übernommen ist `codex/k05-kompatibel` (9c2d4e6), ohne neues Schema. Ergänzt sind Tests für wartende Aufträge und Folgefragen bei einem Zielwechsel. Prüfergebnisse stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md), Einzelheiten in der [Übergabe](../uebergaben/K05.md).

## Zweite Gesamtintegration · Etappe 6 · L03 und L11

Stand vom 30.12.2026. Übernommen sind `claude/l03-arbeitsoberflaeche` (aa2cb0e) und `claude/l11-bedienkomfort` (965b107), ohne neues Schema. Offen bleiben App-Icon, Bedienung auf macOS und die Prüfung mit einem Vorleseprogramm. Prüfergebnisse stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md), Einzelheiten in den Übergaben [L03](../uebergaben/L03.md) und [L11](../uebergaben/L11.md).

## Zweite Gesamtintegration · Etappe 5 · J10

Stand vom 30.12.2026. Übernommen ist `freebuff/j10-projektmanifest` (f5790f0) mit Schema 8. Bei der Integration kamen die einheitliche Schreibweise der Kennung, die Sperre gegen gleichzeitige Git-Aktionen und der Umbruch der Reiter hinzu. `manifest-ui` lief erstmals und bestand unter Windows. Prüfergebnisse und Grenzen stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md), Einzelheiten in der [Übergabe](../uebergaben/J10.md).

## Zweite Gesamtintegration · K04

Stand vom 30.12.2026. Übernommen ist `codex/k04-anthropic` (9d7f4e4). Warteschlange, Notstopp und Kostenrecht aus M07 gelten auch für die Anthropic API, `openai` prüft wartende Aufträge für beide Anbieter. Prüfergebnisse und Grenzen stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md), Einzelheiten in der [Übergabe](../uebergaben/K04.md).

## Zweite Gesamtintegration · Etappe 4 · J09

Stand vom 30.12.2026. Übernommen ist `freebuff/j09-worktrees` (f0252af). Bei der Integration kamen die gemeinsame Sperre, der Hinweis auf ignorierte Dateien und die Tabelle in der abgesicherten Schemaaktualisierung hinzu. `worktrees` und `worktrees-ui` prüfen den Ablauf jetzt auch unter Windows. Prüfergebnisse und Grenzen stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md), Einzelheiten in der [Übergabe](../uebergaben/J09.md).

## Zweite Gesamtintegration · Etappe 3 · M07 und L01

Stand vom 30.12.2026. Übernommen sind `claude/m07-ressourcen` (66fd74a) und `claude/l01-oberflaeche` (644f819). Die Schemanummer ist 6. Die Oberfläche sperrt neue Direktaufträge, Folgefragen und Chatnachrichten nicht mehr, während etwas läuft, und kennzeichnet wartende Aufträge. `queue-ui` prüft das, `openai` prüft wartende API-Aufträge. Prüfergebnisse und Grenzen stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md), Einzelheiten in den Übergaben zu [M07](../uebergaben/M07.md) und [L01](../uebergaben/L01.md).

## Zweite Gesamtintegration · Etappe 2 · Chatarchiv und Agentenverläufe

Stand vom 30.12.2026. Übernommen sind `codex/obsidian-chats` (6d0fdfb), `freebuff/agentenverlauf` (0268ad4) und `claude/nexus-1-verlauf` (8b9c791). Beim Chatarchiv kam die Sperre für einen Vault im Git-Ordner mit eigenem Test hinzu. Seine gleichlautenden Abschnitte in sieben Dokumenten sind durch je einen passenden Text ersetzt. Prüfergebnisse stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md).

## Zweite Gesamtintegration · Etappe 1 · J07-Tests und K03

Stand vom 30.12.2026 auf `integration/2026-12-30`, Ausgangspunkt 1b2f06a. Übernommen sind `claude/j07-testlaufzeit` (12d6bb7) und `codex/k03-api` (64348e2). Einzelheiten stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-30.md), in [K03](../uebergaben/K03.md) und in [J07](../uebergaben/J07.md).

Unter Windows bestanden Build, 401 Tests in 50 Dateien und sieben Oberflächentests. Echte API-Aufrufe sind nicht geprüft. Nächster Schritt: Chatarchiv und Agentenverläufe, danach M07 und L01.

## Obsidian · Automatischer GitHub-Abgleich

Ab 0f908d6 liest vault-sync.mjs die GitHub-Branches über einen separaten lokalen Git-Speicher. Geänderte Branchspitzen erhalten Dokumentation, Chronik und Links im Vault. GitHub-Status.md zeigt den Überblick. Build und 368 Tests bestanden. Windows-Aufgabe bei Anmeldung und alle 15 Minuten erfolgreich getestet. Keine Übertragung lokaler Notizen. Für weitere Rechner den Abgleich separat einrichten.

## Obsidian · Lokale Projektnotizen

Basis bf5146a. Separater Branch codex/obsidian mit lokalem Export der Dokumentation und verknüpfter Git-Chronik. Einzelne geprüfte Notizausschnitte für lokale Direktaufträge. Build, 367 Tests und tests/vault-ui.mjs bestanden. Keine echten Modellaufrufe. Anleitung in README.md. Mit dem Integrationsbranch zusammengeführt, siehe [Integrationsbericht](../reviews/INTEGRATION-2026-12-29.md#obsidian). Bei der Zusammenführung kamen Schutz vor versteckten Zeichen, eine eindeutige Rückfrage und die Ablehnung eines Vaults im Git-Ordner hinzu. Zusammen mit J07 bestanden unter Windows Build, 381 Tests, 12 RAM-Prüfungen und 23 Oberflächenläufe. Die geräteübergreifende Synchronisierung ist offen (OB08).

## Integration · J07 mit M06 zusammengeführt

Stand vom 29.12.2026 auf `integration/2026-12-29`. J07 (97caa6b) ist mit `main` (bf5146a) zusammengeführt. Bestandsaufnahme, Entscheidungen zu jedem Konflikt und Prüfergebnisse stehen im [Integrationsbericht](../reviews/INTEGRATION-2026-12-29.md).

Unter Windows bestanden Build, 376 Tests in 46 Dateien und 12 RAM-Prüfungen. Vier neue Tests in `tests/hostile-git.test.ts` greifen den Push an. Drei davon schlugen vor der Korrektur fehl.

Grenzen: Eine Umschreibung der Adresse in der eigenen Git-Konfiguration des Benutzers (`pushInsteadOf`) wird angezeigt und verwendet, nicht abgelehnt. Ein Push zu einem echten Git-Server wurde nicht geprüft.

## J07 · Push

Vor dem Push zeigt **Push prüfen** im Bereich Remote und Abgleich Ziel (Remote und Adresse), Branch, Ziel-Branch und Upstream sowie alle ausgehenden Commits mit Commit-ID und Kurztext (bis 50 angezeigt, Gesamtzahl genannt). Ohne Upstream wird der gleichnamige Remote-Branch als Ziel bestimmt und beim Push als Upstream eingerichtet. Die Vorschau liest nur lokale Daten und liefert eine einmalige Referenz, die an Projekt, Root, Branch, HEAD, Remote, Adresse, Ziel-Branch, Remote-Tracking-Commit und Anzahl ausgehender Commits gebunden ist. **Push ausführen** sendet erst nach dieser Bestätigung; Änderungen an HEAD, Branch, Remote oder Remote-Stand verwerfen die Bestätigung. Der Push nutzt die Systemanmeldung, HTTPS, SSH und lokale Pfade, keine Hooks, Submodule, Tags, Signaturprogramme oder Wartung, ein 120-s-Limit und einen expliziten RefSpec ohne + und ohne --force. Nach Erfolg vergleicht git ls-remote --refs die Remote-Commit-ID mit dem gepushten Commit; ohne Gleichheit meldet NEXUS einen Fehler. Weist der Remote ab (neuere Commits oder Remote-Regel), bleibt der lokale Commit samt Index, Arbeitsbaum und Entwürfen erhalten. Push verlangt Bearbeiten erlauben, ist bei Klon oder aktivem Auftrag gesperrt und je Repository serialisiert; die Oberfläche sperrt Push prüfen und Push ausführen bei schreibgeschütztem Projekt und zeigt bei vorauslaufendem Remote eine Warnung mit gesperrter Bestätigung. Nach Erfolg werden Diff, Auswahl, Index- und Commit-Zustand zurückgesetzt. Die Netzlogik liegt in core/git-remote.ts, der Git-Reiter in ui/git-tab.tsx.

Zusammen mit dem Remote-Stand 973d799 (M05, D1a; zuvor 7889220 mit M08a; davor 72ec82b mit K06a, K13a, K15a, M03c, M04a, M04b) gebaut und geprüft: 345 Tests in 44 Dateien bestanden, davon 23 Git-Tests in tests/clone.test.ts (6 neue J07-Tests mit lokalem Bare-Remote: Vorschau und Push bis zur verglichenen Commit-ID ohne Tag oder Hook; Abweisung bei neueren Remote-Commits mit erhaltenem lokalem Commit, Index, Arbeitsbaum und Entwurf; Bindung an Projekt, Branch und HEAD; neuer Branch mit Upstream und keine ausgehenden Commits; Zugangsdaten ohne Adressausgabe, fehlender Remote, losgelöster Stand, Konflikte und leeres Repository; strenge Anfrageprüfung). tests/project-ui.mjs bestand unter Xvfb mit abgewiesenem gitPush vor Freigabe, Push prüfen, Bestätigung, Push ausführen und Remote-ID-Vergleich, abgewiesenem Push mit Alert und erhaltenem Commit sowie den bisherigen Explorer-, Rechte-, Editor-, Commit-, Branch-, Abruf-, Fast-forward- und Klonabläufen. Keine Modell- oder Live-Aufrufe; nur lokales Bare-Remote. Die M05-Notstopp-Wächter wirken auch für die ausgelagerten Git-Netzfunktionen (network-Option, processes.spawn, guard in GitRemote und starting für git-push); core/processes.ts rundet began in descends auf volle Sekunden ab, damit ps-Zeiten mit Sekundenauflösung Nachkommen auf Linux und macOS erkennen. Grenzen: kein erzwungener Push, keine Konfliktlösung, keine Remote-Branchliste, kein Prune und keine Tags; R7 unter macOS bleibt offen. Nächster Schritt: J08.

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

Git-Schreibaktionen (Vormerken, Commit, Branch anlegen/wechseln) sind im Hauptprozess über Projects.requireWrite an die Sitzungsfreigabe gebunden. Die Freigabe „Bearbeiten erlauben“ umfasst Editor und Git-Schreiben und ist in Dialog, UI-Hinweis und Tooltip genannt; Agenten liefern nur Vorschläge. Klonziel: pick-clone-target bindet die native Auswahl an Pfad und Verzeichnisidentität (bindCloneTarget), clone-repo weist freie oder nicht ausgewählte Pfade ab, Clones.run prüft Identität und Leerstand unmittelbar vor dem Start erneut. Neue Regressionstests in tests/projects.test.ts und tests/clone.test.ts sowie erweiterte IPC-/UI-/Klonprüfungen in tests/project-ui.mjs. Build und 223 Tests in 29 Dateien sowie tests/project-ui.mjs unter Xvfb bestanden. Keine Modell- oder Live-Aufrufe. Nächster Schritt: R6.

## R4 · Sensible Namen

sensitiveName erkennt jetzt .env/.env.*/.envrc, .npmrc, weitere Konfigurations- und Schlüsselnamen sowie private Schlüsseldateien; sensitivePath prüft alle Pfadabschnitte, sensitiveStaged zusätzlich beide Seiten von Umbenennungen. Die UI warnt bei Auswahl, Vormerken und Commit, markiert sensible Umbenennungen und zeigt Inhalte nie in Meldungen. Zwei neue Regressionstests in tests/git.test.ts und eine erweiterte Prüfung in tests/project-ui.mjs decken Unterordner, .env.production, .npmrc, Schlüssel, Umbenennungen und Bestätigungspflicht ab. Build und 221 Tests in 29 Dateien sowie tests/project-ui.mjs unter Xvfb bestanden. Keine Modell- oder Live-Aufrufe. Nächster Schritt: R5.

## R3 · Abweichende Git-Konfiguration beim Klonen

git clone läuft mit -c core.autocrlf=false -c core.eol=native, damit der Klon-Worktree zu NEXUS-Status und -Diff passt und globale Benutzereinstellungen nicht verändert werden. .gitattributes und gespeicherte CRLF-Bytes bleiben maßgeblich. Zwei Regressionstests in tests/clone.test.ts scheiterten vorher mit simulierter globaler autocrlf=true-Konfiguration und prüfen jetzt LF/CRLF/.gitattributes, sauberen Status, echte Änderungen, Diff und Vormerken. Build und 219 Tests in 29 Dateien sowie tests/project-ui.mjs mit simulierter globaler Konfiguration unter Xvfb bestanden. Keine Modell- oder Live-Aufrufe. Nächster Schritt: R4.

## R2 · Bestätigten Inhalt binden

Der Hauptprozess erstellt vor jedem Commit eine Vorschau (previewCommit, Kanal git-commit-preview) und bindet eine einmalige Referenz an Projekt, HEAD, exakte Indexeinträge (Pfad, Modus, Objekt-ID, Stufe) und einen isolierten Baum. Der Commit prüft diese Bindung erneut, erzeugt den Commit mit commit-tree und aktualisiert die Branch- bzw. HEAD-Referenz per CAS; der echte Index wird weder verändert noch zurückgesetzt. Bei Abweichung wird die Referenz verworfen. Eigene Vormerkungen werden als exakte Indexeinträge geführt; fremde oder teilvorgemerkte gleiche Pfade werden vor git add abgewiesen und bleiben erhalten. Schreibbefehle je Repository sind serialisiert. Die Oberfläche sendet nur die Referenz und Bestätigungen und übernimmt die angezeigte Liste aus der Servervorschau. Neue Regressionstests in tests/git.test.ts prüfen geänderten Inhalt, Dateimodus, zusätzliche Datei, beide Seiten einer Umbenennung, fremde Teilvormerkung, Branchwechsel, Projektbindung und gleichzeitige Commits; alle 217 Tests in 29 Dateien und tests/project-ui.mjs unter Xvfb bestanden. Keine Modell- oder Live-Aufrufe. Nächster Schritt: R3.

## R1 · Ignorierte Dateien beim Branchwechsel schützen

git switch läuft mit --no-overwrite-ignore. Liegt im Zielbranch eine versionierte Datei dort, wo lokal eine ignorierte Datei liegt, bricht der Wechsel ohne Änderung an Datei, HEAD, Index oder Branch ab. Fehlt die Option in der Git-Version, erscheint ebenfalls eine klare Meldung. Zwei Regressionstests in tests/git.test.ts decken Kollision, fehlende Option und sauberen Wechsel ab; der Kollisionstest schlug vor der Korrektur reproduzierbar fehl. Build und 209 Tests in 29 Dateien bestanden. Keine Modell- oder Live-Aufrufe. Nächster Schritt: R2.

Ältere Einträge von J05 bis Beta D3 stehen im [zweiten Umsetzungsarchiv](UMSETZUNG-ARCHIV-2.md); noch ältere bis Beta D1 im [Umsetzungsarchiv](UMSETZUNG-ARCHIV.md).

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
