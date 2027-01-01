# Zweite Gesamtintegration

Begonnen am 30.12.2026 auf Stand 1b2f06a. Verantwortlich: Claude 1 im ausdrücklichen Auftrag eines Entwicklers. Integriert wird in Etappen, jede mit eigenem Pull Request. M08 gehört nicht dazu und folgt getrennt.

## Bestand

| Arbeit | Branch und Stand | Befund | Etappe |
|---|---|---|---|
| J07, Push-Tests | `claude/j07-testlaufzeit` 12d6bb7 | Nur Tests, strengere Prüfung als vorher | 1 |
| K03, OpenAI-API | `codex/k03-api` 64348e2 | Bereit für Direktaufträge | 1 |
| K04, Anthropic-API | `codex/k04-anthropic` 9d7f4e4 | Übernommen, nachträglich beauftragt | K04 |
| Chatarchiv | `codex/obsidian-chats` 6d0fdfb | Übernommen mit zusätzlicher Sperre | 2 |
| Agentenverläufe | `claude/nexus-1-verlauf`, `claude/m07-ressourcen`, `claude/l01-oberflaeche`, `freebuff/agentenverlauf` | Geprüft, keine privaten Daten gefunden. Claude 3 kommt mit L01, Freebuff 2 mit J08 und J10, Claude 2 mit M08 | 2 bis 4 |
| M07, Warteschlange | `claude/m07-ressourcen` 66fd74a | Übernommen, Oberfläche angepasst | 3 |
| L01, Einrichtung | `claude/l01-oberflaeche` 644f819 | Übernommen | 3 |
| J09, Worktrees | `freebuff/j09-worktrees` f0252af | Übernommen, drei Lücken geschlossen | 4 |
| J08, Konflikte | `freebuff/j08-konflikte` 11de77a | **Zwei von zehn Quelldateien fehlen:** `core/git.ts` und `tests/git.test.ts` | Offen |
| J10, Projektmanifest | `freebuff/j10-projektmanifest` f5790f0 | Übernommen, zwei Lücken geschlossen | 5 |
| L03, Arbeitsoberfläche | `claude/l03-arbeitsoberflaeche` aa2cb0e | Übernommen, nachträglich beauftragt | 6 |
| L11, Bedienkomfort | `claude/l11-bedienkomfort` 965b107 | Übernommen, nachträglich beauftragt | 6 |
| K05, Kompatible Endpunkte | `codex/k05-kompatibel` 9c2d4e6 | Übernommen, Tests ergänzt | 7 |
| M08, Dauerbetrieb | `claude/m08e-abschlussmessung` 09d2b79 | Bereit nach Angabe von Claude 2 | 8, getrennt |

Die Beilagen zu J08 und J10 sind lesbar und stimmen mit den dort angegebenen Prüfsummen überein. Freebuff 2 hat die Quelldateien am 30.12.2026 nachgeliefert, bei J08 noch unvollständig.

## Etappe 1 · J07-Tests und K03

Beide Branches ließen sich ohne Konflikt zusammenführen.

**Geprüft an K03:**

- Festes Ziel ohne Weiterleitungen, Antwort begrenzt, Schlüssel nur innerhalb von `secrets.use`, keine Fehlertexte des Anbieters.
- Freigabe nur für die Sitzung nach Rückfrage im Hauptprozess. Notstopp, Schlüsselwechsel und Neustart entziehen sie.
- Direktaufträge brauchen ein Profil mit Modell sowie die Rechte für Internetzugriff und kostenpflichtige Modelle. Der Standard ist „verboten“.
- Chat, Board und Dateivorschläge können die API nicht aufrufen.
- Die API gilt nicht als lokal und erhält keine Obsidian-Notizen, auch nicht über Folgefragen.
- Ein gesetztes USD-Limit verhindert den Start, weil die API keine Kosten meldet.
- Kein neues Datenbankschema. Bestehende Profile bleiben unverändert.

**Hinweis zu bestehenden Profilen:** „Kostenpflichtige Modelle“ war bisher ein Recht ohne Wirkung. Wer es schon erlaubt hat, erlaubt damit jetzt die API. Schlüssel, Freigabe der Sitzung und ein eigenes Profil sind trotzdem nötig.

**Tests unter Windows:** Build, 401 Tests in 50 Dateien ohne Zeitüberschreitung, `openai-ui`, `capabilities-ui`, `secrets-ui`, `profiles-ui`, `usage-ui`, `emergency-ui` und `vault-ui` bestanden. Kein echter API-Aufruf.

**Übernahme:** Seit dem 30.12.2026 in `main` mit [Pull Request 3](https://github.com/umutlocke/NEXUS/pull/3), Commit 005cf40. GitHub teilte den Prüfungen über eine Stunde lang keinen Rechner zu, auch nicht nach einem Neustart. Ein Entwickler gab die Übernahme deshalb ohne diese Ergebnisse frei. Für macOS steht der Nachweis aus, der Lauf auf `main` holt ihn nach.

## Etappe 2 · Chatarchiv und Agentenverläufe

**Chatarchiv:** Es arbeitet nur lokal, sendet nichts und überschreibt keine bearbeiteten Dateien. Zwei Anpassungen bei der Übernahme:

- Der Vault-Export lehnt einen Vault im Git-Ordner ab, das Chatarchiv tat es nicht. Private Chats hätten in einen Commit gelangen können. Die Sperre ist ergänzt und getestet.
- Derselbe Absatz stand in sieben Dokumenten und führte dort zu Konflikten. Jedes Dokument hat jetzt einen eigenen passenden Text.

**Agentenverläufe:** Claude 1 und Freebuff 1 sind übernommen. Alle Verläufe wurden automatisch nach E-Mail-Adressen, lokalen Pfaden und bekannten Schlüsselformaten durchsucht, ohne Treffer.

**Tests unter Windows:** Build, 404 Tests in 51 Dateien und 12 RAM-Prüfungen bestanden. Der Code der App ist in dieser Etappe unverändert, deshalb entfielen die Oberflächentests. Die Einrichtung der Windows-Aufgabe wurde nicht erneut ausgeführt.

## Etappe 3 · M07 und L01

**Konflikte:** Nur die Liste gesperrter Kanäle in `core/main.ts` und der doppelt vorhandene Agentenverlauf von Claude 1. Dort gilt der neuere Stand aus M07.

**Schema 6:** M07 und L01 hatten beide die Nummer 5 mit unterschiedlichen Tabellen vergeben. Beide ergänzen nur Tabellen. Vor der Aktualisierung sichert NEXUS das bisherige Profil, `backup-ui` und `schema` prüfen den Weg von einem Altprofil.

**Oberfläche:** Neue Direktaufträge, Folgefragen und Chatnachrichten lassen sich absenden, während etwas läuft. Ein wartender Auftrag zeigt seinen Wartegrund und keine fremde Vorschau. `queue-ui` prüft beides.

**K03 und M07 zusammen:** Verliert ein wartender API-Auftrag das Kostenrecht oder wird die API abgeschaltet, startet er nicht. `openai` prüft beide Fälle. Chat, Board und Dateivorschläge lehnen die API weiter ab, sie wird nie automatisch wiederholt.

**Geänderter Test:** M07 fragt vor dem Fortsetzen nach, wenn ein abgebrochener Online-Aufruf bereits Kontingent verbraucht haben kann. `board-ui` beantwortete diese Rückfrage nicht und blieb hängen. Der Test prüft jetzt den Warntext und bestätigt ihn.

**Tests unter Windows:** Build, 462 Tests in 54 Dateien, 23 Oberflächentests, `smoke`, `beta-run`, `ram`, Lasttest und 12 RAM-Prüfungen bestanden. Ein früherer Lauf neben Lasttests anderer Agenten meldete drei Zeitüberschreitungen in Git-Tests. Das Limit blieb unverändert. Nicht gestartet: `codex-store-ui` und `beta-upgrade` (brauchen ein gebautes Programm) sowie `continue` (echtes Kontingent).

**Übernahme der Etappen 2 und 3:** Seit dem 30.12.2026 in `main` mit [Pull Request 4](https://github.com/umutlocke/NEXUS/pull/4), Commit 6a5b953, ebenfalls nach Freigabe durch einen Entwickler ohne Ergebnisse von GitHub. Für macOS steht der Nachweis aus.

## Etappe 4 · J09

**Bei der Prüfung geschlossen:**

- **Eigene Sperre:** Worktree-Aktionen warteten nicht auf andere Git-Aktionen desselben Projekts. Beide teilen sich jetzt eine Sperre, mit Test.
- **Ignorierte Dateien:** Git löscht sie beim Entfernen eines Worktrees ohne Hinweis mit. Die Vorschau nennt sie jetzt. Kommen danach neue hinzu, verfällt die Bestätigung.
- **Tabelle außerhalb der Schemaaktualisierung:** Sie entsteht jetzt in derselben Transaktion wie alle anderen. Schema 7 statt 5.

**Tests:** Angepasst sind das Überschreiben der versteckten Datei `.git` unter Windows und die feste Schemanummer. Ein langer Test ist auf drei verteilt.

**Tests unter Windows:** Build, 476 Tests, 24 Oberflächentests mit `worktrees-ui` und `project-ui`, `smoke`, `beta-run`, `ram`, Lasttest und 12 RAM-Prüfungen bestanden. Ein erster voller Lauf meldete drei Zeitüberschreitungen in Git-Tests, die Wiederholung keine. Diese Tests liegen unter Last nah am Limit von fünf Sekunden.

**Übernahme:** Seit dem 30.12.2026 in `main` mit [Pull Request 5](https://github.com/umutlocke/NEXUS/pull/5), Commit b00cfc5, nach Freigabe durch einen Entwickler ohne Ergebnisse von GitHub.

## K04 · Anthropic-API

**Konflikt:** Nur die Liste gesperrter Kanäle in `core/main.ts`.

**Geprüft an K04:**

- **M07:** Wartende Aufträge starten nicht mehr, wenn Kostenrecht oder Freigabe entzogen wurden. Der vorhandene Test läuft jetzt für beide Anbieter. Der Notstopp setzt beide Freigaben zurück.
- **Kosten:** Ein USD-Limit sperrt vor dem Versand, weil die Schnittstelle keine Kosten meldet.
- **Verbrauch:** Eingabe, Cache und der letzte gemeldete Ausgabewert werden summiert. Ohne Abschluss bleibt der Verbrauch unbekannt.
- **L03:** Die Dateien von `claude/l03-arbeitsoberflaeche` (2a6c73c) übersetzen ohne Fehler zusammen mit K04. Übernommen sind sie nicht.

**Grenze:** Keine echten Aufrufe. Neuere Claude-Modelle senden Denkblöcke, die der Adapter noch ablehnt.

**Tests unter Windows:** Build, 492 Tests in zwei Läufen ohne Zeitüberschreitung, 25 Oberflächentests mit `anthropic-ui`, `smoke`, `beta-run`, `ram`, Lasttest und 12 RAM-Prüfungen bestanden.

**Übernahme:** Seit dem 30.12.2026 in `main` mit [Pull Request 6](https://github.com/umutlocke/NEXUS/pull/6), Commit 38862a0, nach Freigabe durch einen Entwickler ohne Ergebnisse von GitHub. Für macOS steht der Nachweis aus.

## Etappe 5 · J10

Die elf Quelldateien entsprechen der geprüften Patchbeilage. Schema 8 statt 5.

**Bei der Prüfung geschlossen:**

- **Kennung:** In Großbuchstaben galt dieselbe Kennung als eine andere und umging die Prüfung auf Duplikate. Mit Test.
- **Sperre:** Der Export wartet jetzt auf laufende Git-Aktionen desselben Projekts.
- **Reiterzeile:** Mit fünf Reitern lag **Rechte** hinter dem Editor und war nicht anklickbar. `project-ui` hat das gefunden, die Reiter brechen jetzt um.

**Geänderter Test:** Verknüpfungen auf Dateien verlangen unter Windows Adminrechte. Dort prüft der Test dieselbe Sperre mit einer Junction.

**Grenze:** Projekte mit mehr als 2000 Dateien lehnt das Manifest ab. Es zählt auch Ordner, die Git ignoriert, etwa `node_modules`. J10 bleibt deshalb **teilweise**.

**Tests unter Windows:** Build, 482 Tests in zwei Läufen ohne Zeitüberschreitung, 25 Oberflächentests, `smoke`, `beta-run`, `ram`, Lasttest und 12 RAM-Prüfungen bestanden. Nach dem Zusammenführen mit K04 bestanden erneut Build, 498 Tests, `manifest-ui`, `anthropic-ui`, `project-ui` und `worktrees-ui`.

**Übernahme:** Seit dem 30.12.2026 in `main` mit [Pull Request 7](https://github.com/umutlocke/NEXUS/pull/7), Commit 9608e8c. Pull Request und `main` bestanden auf Windows, macOS Intel und Apple Silicon ([Lauf](https://github.com/umutlocke/NEXUS/actions/runs/52851558587)).

Vorher scheiterte `main` 38862a0 auf zwei Plattformen ([Lauf](https://github.com/umutlocke/NEXUS/actions/runs/52828774918)). Auf Apple Silicon verdeckte der Editor den Reiter **Rechte**, das behebt der Umbruch der Reiter. Unter Windows schrieb ein Löschtest seine Daten einzeln und überschritt 5 Sekunden. Er nutzt jetzt eine Transaktion, Zeitlimit und Prüfungen sind unverändert.

## Etappe 6 · L03 und L11

L11 baut auf L03 auf. Beide ließen sich ohne Konflikte übernehmen, kein neues Schema.

**Geprüft:**

- **Rechte und Kosten:** Die neue Oberfläche nutzt nur vorhandene Kanäle. Neu ist allein `notify` mit festen Texten.
- **K04:** API-Profile erhalten in Tabs keinen Chat.
- **K05, vorab auf einem lokalen Probestand:** Build, 60 Tests zu Oberfläche und Anbietern sowie `compatible-ui`, `desk-ui`, `comfort-ui` und `capabilities-ui` bestanden.
- **J10:** Konflikte in `core/main.ts`, `core/schema.ts`, `shared/api.ts` und `ui/workspace.tsx` gibt es nur gegen den alten Branch von Freebuff 2. Gegen `main` sind es keine, Manifest und Schema 8 bleiben vollständig erhalten.
- **Tastenkürzel aus J13:** Der Editor nutzt Strg mit S, F, H, W, Y, Z und Tab. Alle sind in `ui/shortcuts.ts` reserviert, ein Test meldet Überschneidungen.
- **J12 und J13:** Beide stehen schon mit `main` in Konflikt und müssen vor ihrer Integration angepasst werden.

**Tests verschärft:** `waitForFunction` wartet nicht auf Bedingungen mit `async`. Neun Stellen in `emergency-ui`, `hostile-ui`, `letters-ui`, `project-ui` und `queue-ui` kehrten deshalb sofort zurück. Sie nutzen jetzt `tests/truly.mjs`.

**Tests unter Windows, lokal:** Build, 28 Oberflächentests, `smoke`, `beta-run`, `ram`, Lasttest und 12 RAM-Prüfungen bestanden, dazu `emergency-ui` zehnmal in Folge.

**`npm test` lokal nicht grün:** 510 bis 514 von 518 bestanden. Vier bis acht Tests, die viele Git-Prozesse starten, überschritten ihr Zeitlimit. Direkt daneben scheiterte `main` 9608e8c auf demselben Rechner an denselben Tests, obwohl er vorher lokal und auf GitHub bestand. Der Lauf dauerte rund 90 statt 52 Sekunden. Ursache ist also der langsamere Rechner, nicht L03 oder L11. Zeitlimits blieben unverändert, maßgeblich ist die Prüfung auf GitHub.

**GitHub:** Windows und macOS Intel bestanden sofort. Für Apple Silicon war zuerst kein Rechner frei, der Job startete nicht. Im zweiten Anlauf bestand er ([Lauf](https://github.com/umutlocke/NEXUS/actions/runs/52860584936)).

**Übernahme:** Seit dem 31.12.2026 in `main` mit [Pull Request 8](https://github.com/umutlocke/NEXUS/pull/8), Commit 437b871. Auch `main` bestand auf allen drei Plattformen ([Lauf](https://github.com/umutlocke/NEXUS/actions/runs/52864475223)).

## Etappe 7 · K05

Ohne Konflikte übernommen, kein neues Schema und keine neue Abhängigkeit.

**Geprüft im Zusammenspiel mit L03, L11 und M07:**

- **Anbieterlisten:** `compatible` steht in Verbindungen, Profilen, Auftragsauswahl und Einstellungen. Einrichtungsassistent und Leitstand zeigen wie bei K03 und K04 keine APIs.
- **Modellzuordnung:** Ein Profil enthält einen Hash aus Ziel und Modell. Folgefragen übernehmen das ursprüngliche Profil.
- **Berechtigungen:** Online- und Kostenrecht sind Pflicht, auch für Dienste auf dem eigenen Rechner. Die Arbeitsoberfläche bietet keinen Chat an.
- **Warteschlange und Notstopp:** Ohne Recht oder Freigabe startet ein wartender Auftrag nicht. Der Notstopp trennt das Ziel.

**Ergänzte Tests:** Entzug von Recht und Freigabe bei wartenden Aufträgen. Nach einem Zielwechsel erhält das neue Ziel weder wartende Aufträge noch Folgefragen. Ohne die Zielprüfung schlägt der Test fehl.

**Tests unter Windows, lokal:** Build, 29 Oberflächentests, `smoke`, `beta-run`, `ram`, Lasttest und 12 RAM-Prüfungen bestanden.

**`npm test` lokal nicht grün:** In zwei Läufen bestanden 522 und 521 von 529. Sieben beziehungsweise acht Tests mit vielen Git-Prozessen überschritten ihr Zeitlimit, wie schon in Etappe 6 auch auf `main`. Claude 3 meldet dasselbe für sechs Tests, auch in einem Lauf mit nur einem Testprozess. In einem weiteren Gesamtlauf waren es elf, neu dabei je ein Test aus `clone`, `git` und `vault-export` und zwei aus `worktrees`.

**Messung dazu:** Die betroffenen Tests starten je 40 bis 58 Prozesse, fast alle davon Git. Während der Messung liefen Oberflächentests, ein Aufruf dauerte dabei rund 100 ms. Schon ein einfacher Prozessstart kostet auf diesem Rechner etwa 75 ms, auch ohne Git. Git selbst ist seit Oktober unverändert. Die Summe der Aufrufe liegt damit an der Grenze von fünf Sekunden. Warum Prozessstarts hier so lange dauern, ist nicht geklärt.

**GitHub und Übernahme:** Seit dem 31.12.2026 in `main` mit [Pull Request 9](https://github.com/umutlocke/NEXUS/pull/9), Commit 6ef8df2. Der Pull Request bestand auf allen drei Plattformen. Auf `main` scheiterten zuerst neun Tests unter Windows auf einem langsamen Rechner, für Apple Silicon war keiner frei. Im zweiten Anlauf bestanden alle drei ([Lauf](https://github.com/umutlocke/NEXUS/actions/runs/52880613187)).

## Zwischenschritt · Tests an der Zeitgrenze

Zeitlimits sind unverändert, keine Prüfung ist entfallen.

**Ursache:** Jeder betroffene Test startete bis zu 58 Prozesse. Ein Prozessstart dauert je nach Last des Rechners rund 45 bis 100 ms.

**Geändert:**

- `core/worktrees.ts` und `core/worktree-git.ts` prüften an vier Stellen zweimal direkt hintereinander dasselbe und fragten einen neuen Worktree doppelt ab. Jede Git-Aktion behält die Prüfung unmittelbar davor.
- Tests kopieren fertige Vorlagen, lesen Commit-IDs aus Dateien und legen Worktrees in der Vorbereitung an. Drei lange Tests sind geteilt.

**Ergebnis:** Sieben volle Läufe ohne Zeitüberschreitung, zwei davon im Wechsel mit dem alten Stand unter gleicher Last. Im siebten scheiterten die beiden unten genannten Prozesstests. In einem achten Lauf, schon zusammen mit M08e und während andere Sitzungen auf dem Rechner arbeiteten, brauchte ein Worktree-Test 5,2 Sekunden und scheiterte. Einzeln braucht er 1,1 bis 3,5 Sekunden. Unter starker Last bleibt das Zeitlimit also erreichbar. Über drei Sekunden lagen vorher 16 und 17 Tests, danach 10 und 2. Gegenproben ohne Schreibprüfung, ohne Baumvergleich und ohne Schutz ignorierter Dateien schlagen wie erwartet fehl.

**Dabei gefunden:** Windows bricht Prozessabfragen zeitweise selbst ab, mit „Aufruf wurde abgebrochen“ oder „Kontingentverletzung“. Dann scheitern zwei Tests in `processes.test.ts`. Denselben Prüffehler zeigte der rote Lauf von `main` auf GitHub, dort ist die Ursache nicht belegt. Welches Programm den Windows-Dienst auslastet, ist offen.

- **Behoben:** Ein Klon lief weiter, wenn `taskkill` scheiterte. NEXUS beendet ihn jetzt direkt. Ein Test stellt das nach.
- **Nicht behoben:** Der Notstopp erreicht in diesem Zustand keine Unterprozesse. Die beiden Tests bleiben unverändert und können weiter scheitern.

**Zweite Ursache auf GitHub:** Der [erste Lauf](https://github.com/umutlocke/NEXUS/actions/runs/53149094962) von Pull Request 10 scheiterte unter Windows an fünf Tests, die Datenbankdateien schreiben. Die Git-Tests bestanden. Auf den Windows-Rechnern von GitHub dauert ein Speichervorgang auf Laufwerk C: im Mittel 20 bis 32 ms, in der Spitze 322 ms. Auf dem Arbeitslaufwerk D: sind es unter 1 ms, [gemessen auf vier Rechnern](https://github.com/umutlocke/NEXUS/actions/runs/53150518122). `npm test` legt seine Testdaten dort jetzt auf dem Arbeitslaufwerk ab. Die übrigen Prüfschritte nutzen weiter das Standardlaufwerk.

Im [nächsten Lauf](https://github.com/umutlocke/NEXUS/actions/runs/53150765124) brauchte `npm test` unter Windows 48 statt 111 Sekunden und bestand. Auf Apple Silicon scheiterte ein Test beim Kopieren einer Git-Vorlage: Git räumt nach einem Commit im Hintergrund auf und löscht dabei eine Sperrdatei. Der Fehler ließ sich lokal nachstellen. Die Testhilfen schalten dieses Aufräumen jetzt ab. NEXUS selbst ist davon nicht betroffen.

**Übernahme:** Seit dem 01.01.2027 in `main` mit [Pull Request 10](https://github.com/umutlocke/NEXUS/pull/10), Commit 74a51f6. [Lauf auf drei Plattformen](https://github.com/umutlocke/NEXUS/actions/runs/53153622046) bestanden.

## Etappe 8 · K06 und K07

Beide Branches ohne Konflikte übernommen, kein neues Schema und keine neue npm-Abhängigkeit.

| Geprüft | Ergebnis |
|---|---|
| Anbieterfähigkeiten | Verfügbarkeit wird jetzt je Modell geprüft. OpenRouter und Gemini bleiben Direktaufträge mit Online- und Kostenrecht |
| Kontextfreigaben | Frühere Nachrichten und Wissen erfordern vor jeder Online-Übertragung eine Bestätigung. Obsidian-Notizen erreichen weder ein Review noch einen zweiten Empfänger |
| Notstopp | Trennt OpenRouter und Gemini wie jede kompatible API. Während eines Entwurfs geht danach nichts an die Prüfseite |
| Gemischte Reviews | Zwei Profile und Bestätigung nötig. Dritte Empfänger und kostenpflichtige APIs werden abgelehnt. Folgefrage und Neustart behalten die Prüfseite |

**Ergänzte Tests:** Notstopp während des Entwurfs eines gemischten Reviews und Obsidian-Notizen mit Online-Empfänger.

**Tests unter Windows, lokal:** Build, 545 von 545 Tests, 30 Oberflächentests, `smoke`, `beta-run`, `ram`, Lasttest und 12 RAM-Prüfungen bestanden.

**Angepasster Test:** `memory-ui` scheiterte nach der Übernahme von K07, auf `main` bestand er. NEXUS fragt jetzt auch bei dauerhaft erlaubter Rolle nach, bevor Wissen an einen Online-Anbieter geht. Der Test lehnt zuerst ab, bestätigt dann und prüft, dass der Dialog Empfänger und Konto nennt, aber keinen Inhalt.

**Nicht geprüft:** echte Aufrufe über OpenRouter und Gemini, Abrechnung, Start der Gemini-CLI auf macOS.

**Übernahme:** Seit dem 01.01.2027 in `main` mit [Pull Request 11](https://github.com/umutlocke/NEXUS/pull/11), Commit 3b697b3. [Lauf auf drei Plattformen](https://github.com/umutlocke/NEXUS/actions/runs/53161912709) im ersten Anlauf bestanden.

## Etappe 9 · K08 und K09

`codex/k09-ersatz` enthält K08 und wurde ohne Konflikte übernommen. Kein neues Schema, keine neue Abhängigkeit.

| Geprüft | Ergebnis |
|---|---|
| Warteschlange | Plan und Freigabe gelten beim Start aus der Warteschlange erneut. Nach einem Ausfall pausiert die Karte |
| Lokale Zeitlimits | K09 stufte die Meldungen des Branches `freebuff/local-model-timeouts` als Verbindungsfehler ein. Behoben |
| Verbrauch | Jeder Versuch wird mit seinem Anbieter verbucht und zählt zum Kartenlimit. Automatische Wiederholungen sind mit Ausfallprofil aus |
| Berechtigungen | Ersatz nur aus der Freigabeliste. Lokale Bindung, Rollenrechte, Delegation und USD-Limit gelten auch für ihn |
| Notstopp | Nach einem Notstopp im Ersatzlauf startete die Karte wieder beim ausgefallenen Modell. Behoben |

**Ergänzte Tests:** Notstopp im Ersatzlauf, vier Arten lokaler Zeitlimits, keine automatische Wiederholung samt Verbuchung. Ohne die jeweilige Korrektur oder Sperre schlagen sie fehl.

**Tests unter Windows, lokal:** Build, 564 von 564 Tests, 30 Oberflächentests, `smoke`, `beta-run`, `ram`, Lasttest und 12 RAM-Prüfungen bestanden.

**Nicht geprüft:** echte Ausfälle, echte Kontingentgrenzen und die Bedienung auf macOS.

**Übernahme:** Seit dem 01.01.2027 in `main` mit [Pull Request 12](https://github.com/umutlocke/NEXUS/pull/12), Commit 0e5f1da. [Lauf auf drei Plattformen](https://github.com/umutlocke/NEXUS/actions/runs/53166555698) bestanden. Im Pull Request fehlte GitHub zuerst ein freier Rechner für Apple Silicon, die Wiederholung bestand.

## Etappe 10 · Lokale Modelle

| Branch | Stand | Übernahme |
|---|---|---|
| `freebuff/local-routing-integration` | 92a83fe | direkt |
| `freebuff/local-model-timeouts`, `freebuff/local-model-discovery` | 0bd85b3, 0adbf6b | darin enthalten |
| `codex/k08-modellwahl`, `codex/k09-ersatz` | 194244d, 7a71984 | darin enthalten, schon seit Etappe 9 in `main` |

**Konflikte:** `core/runner.ts` und `tests/fallback.test.ts`. Freebuff 1 und die Integration hatten unabhängig voneinander denselben Fehler bei der Erkennung lokaler Zeitlimits behoben. Übernommen ist die Lösung von Freebuff 1 über die Fehlerklasse. Das Ausfallprofil bleibt nach einem Notstopp weiterhin erhalten, der Test dazu nutzt jetzt die echte Fehlerklasse und alle fünf Phasen.

**Tests unter Windows, lokal:** Build, 623 von 623 Tests, 30 Oberflächentests, `smoke`, `beta-run`, `ram`, Lasttest und 12 RAM-Prüfungen bestanden.

**Grenze:** Denktext gilt nicht als Fortschritt. Denkt ein lokales Modell länger als drei Minuten ohne Antworttext, bricht NEXUS ab. Vorher lag die Grenze für den ganzen Aufruf bei drei Minuten.

**Nicht geprüft:** echte Aufrufe an Ollama und LM Studio.

**Übernahme:** Seit dem 01.01.2027 in `main` mit [Pull Request 13](https://github.com/umutlocke/NEXUS/pull/13), Commit d9fe926. [Lauf auf drei Plattformen](https://github.com/umutlocke/NEXUS/actions/runs/53173724336) bestanden.

## Etappe 11 · M08 Langzeitstabilität

`claude/m08e-abschlussmessung` (09d2b79) enthält `claude/m08-performance` vollständig. Kein neues Schema.

**Konflikte**

- `core/graph.ts`: M08 lädt Texte nach, K07 bestimmt den Prüfer aus dem gespeicherten Profil. Beides gilt jetzt zusammen.
- `tests/letters-ui.mjs` und `tests/memory-ui.mjs`: Die Prüfungen beider Seiten bleiben erhalten.

**Bestätigte gemeinsame Dateien:** `core/history.ts`, `shared/graph.ts`, `shared/collab.ts`, `ui/timeline.tsx` und `ui/fact-texts.ts`, wie in der [Übergabe](../uebergaben/M08.md) beschrieben.

**Tests unter Windows, lokal:** Build, 628 von 628 Tests, 30 Oberflächentests, `smoke`, `beta-run`, `ram`, Lasttest, 12 RAM-Prüfungen und der Warteschlangentest `tests/stress/queue.mjs` bestanden. Mit vier gleichzeitigen Aufträgen blockiert das Fenster nicht, der Hauptprozess höchstens 118 ms.

**Nicht geprüft:** Messungen auf macOS. Der mehrstündige Dauerlauf stammt vom Branch und wurde mit dem zusammengeführten Stand nicht wiederholt.

**Übernahme:** Seit dem 01.01.2027 in `main` mit [Pull Request 14](https://github.com/umutlocke/NEXUS/pull/14), Commit 34a7ed8. [Lauf auf drei Plattformen](https://github.com/umutlocke/NEXUS/actions/runs/53177928018) bestanden.

## Etappe 12 · L05a Darstellung von Nachrichten

`claude/l05a-nachrichten` (ba5a929) wurde nach M08 ohne Konflikte übernommen. Die Scrollkorrektur in `ui/letters.tsx` stand wortgleich auf beiden Branches und ist nur einmal enthalten.

**Geprüft im Code:** Der Parser liefert nur Daten, und die Oberfläche setzt an keiner Stelle HTML oder anklickbare Verweise ein.

**Tests unter Windows, lokal:** Build, 636 von 636 Tests, 31 Oberflächentests, darunter neu `message-ui`, dazu `smoke`, `beta-run`, `ram`, Lasttest und 12 RAM-Prüfungen bestanden.

**Nicht geprüft:** macOS, gepacktes Programm, Vorleseprogramme, echte Modellantworten und das Schreiben in die echte Zwischenablage.

**Übernahme:** Seit dem 01.01.2027 in `main` mit [Pull Request 15](https://github.com/umutlocke/NEXUS/pull/15), Commit 518fab5. [Lauf auf drei Plattformen](https://github.com/umutlocke/NEXUS/actions/runs/53179409533) vor der Übernahme bestanden.

## Etappe 13 · Beta-Upgrade

| Branch | Stand | Übernahme |
|---|---|---|
| `claude/k09c-upgrade-sicherheit` | e05bf6e | direkt |
| `claude/beta-upgrade-abnahme` | e064266 | darin enthalten |

**Doppelte Arbeit vermieden:** Die Integration und Claude 2 hatten beide behoben, dass NEXUS das Ausfallprofil nach einem Absturz vergisst. Übernommen ist die umfassendere Fassung von Claude 2, der Test der Integration bleibt zusätzlich.

**Schema 9:** Die Integration hat der neuen Nummer zugestimmt. Seit K09 speichern Karten ein Feld, an dem ältere Stände scheitern. Mit der neuen Nummer lehnen Stände ab Schema 1 das Profil mit klarer Meldung ab. Tabellen ändern sich nicht.

**Tests unter Windows, lokal:** Build, 682 Tests, 32 Oberflächentests, Start, Neustart, Arbeitsspeicher, Last und zwölf RAM-Prüfungen mit Schema 9 bestanden. `upgrade-faults` bestand mit Abbrüchen vor jedem von 57 und 58 Schritten, vollem Datenträger, Sperren und nicht zu öffnenden Profilen.

**Upgrade-Matrix von Claude 2:** 17 Ausgangsstände mit K06 bis K09 und lokalen Zeitlimits bestanden, geprüft mit Schema 8. Schema 9 wurde dort mit sechs Ausgangsständen getrennt erprobt.

**Matrix mit Schema 9:** Claude 2 hat sie am 01.01.2027 mit `main` 751d0c0 wiederholt. Alle 19 Ausgangsstände bestehen beide Prüfungen, `upgrade-faults` ebenfalls, [Protokoll](../uebergaben/K09C-UPGRADE.md).

**Nicht geprüft:** die Matrix unter macOS und das Upgrade mit dem Installationsassistenten.

**Übernahme:** Seit dem 01.01.2027 in `main` mit [Pull Request 16](https://github.com/umutlocke/NEXUS/pull/16), Commit 751d0c0. [Lauf auf drei Plattformen](https://github.com/umutlocke/NEXUS/actions/runs/53183499158) vor der Übernahme bestanden. Für Apple Silicon fehlte GitHub zuerst ein freier Rechner, die Wiederholung bestand.

## Etappe 14 · L05b Nachrichtenverwaltung

`claude/l05b-nachrichtenverwaltung` (41b3a45) wurde ohne Konflikte übernommen. L05a war schon enthalten. `tests/letters-ui.mjs` bleibt in der strengeren Fassung aus M08.

**Rechte bei Zitaten, am Code geprüft:** NEXUS entscheidet für jeden Empfänger einzeln, ob das Zitat mitgeht. Für ein zurückgehaltenes Zitat verlangt es **Kontext** und **Kontakt** nicht mehr, weil es nichts überträgt. Sobald ein fremdes Profil das Zitat erhält, gelten beide Rechte weiter. Die Integration hat das bestätigt.

**Tests unter Windows, lokal:** Build, 695 Tests, 33 Oberflächentests, darunter neu `letter-manage-ui`, dazu Start, Neustart, Arbeitsspeicher, Last und zwölf RAM-Prüfungen bestanden.

**Nicht geprüft:** Bedienung auf macOS, gepacktes Programm, Vorleseprogramme und echte Modelle.

**Übernahme:** Seit dem 01.01.2027 in `main` mit [Pull Request 17](https://github.com/umutlocke/NEXUS/pull/17), Commit 202e7b2. [Lauf auf drei Plattformen](https://github.com/umutlocke/NEXUS/actions/runs/53187286027) vor der Übernahme bestanden.

## Etappe 15 · Skills, Austausch und Projektgedächtnis

`freebuff/j11c-backup` (267698a) enthält K10, K11, J11, J11b, J11c und OB03 als zusammengehörigen Stand. Die Einzelbranches wurden nicht zusätzlich übernommen. Der einzige Konflikt lag in `ui/board.tsx`.

**Schema 10:** K11 speichert ausgeschlossene Skills in Aufgaben. Ältere Stände scheitern an diesem Feld. Der Schutztest aus K09c hat das gemeldet.

**Bei der Integration behoben:**

| Fehler | Folge | Test |
|---|---|---|
| Kurze Windows-Sperre von `exchange-state.json` beim Upgrade | NEXUS startete nicht, statt zu warten | `backup-exchange` |
| Beschädigte `skill-state.json` | Die gesamte Oberfläche blieb leer | `skill-library`, `skill-library-ui` |
| Skill-Ordner bei jeder Aktualisierung zweimal gelesen | Mit 89 Skills rund 65 ms Stillstand | gemessen |
| Mehr als fünf passende Skills | Die automatische Modellwahl brach ab | `router` |
| Skill mit gleicher Version, aber anderem Text | Ein pausierter Auftrag hätte alte Ergebnisse weiterverwendet | `checkpoint` |
| Bibliothek nur 650 Pixel breit | Versionsverlauf kaum lesbar | `skill-library-ui` |

Vier Tests setzten Linux voraus. Sie prüfen unter Windows jetzt eine Junction statt eines symbolischen Links und schließen ihre Datenbanken. Die Prüfung der Unix-Dateirechte entfällt dort.

**Sicherungen:** Format 1 bleibt lesbar. Junctions, harte Links und eine echte Windows-Sperre sind geprüft. Die Installationskennung bleibt auf einem zweiten Rechner erhalten, sie dient nur als Herkunftsangabe.

**Vault:** Die Integration hat an den eingerichteten Windows-Aufgaben nichts geändert und `install-vault-sync.ps1` nicht ausgeführt.

**Tests unter Windows, lokal:** Build, 781 Tests, 34 Oberflächentests, darunter neu `skill-library-ui`, dazu Start, Neustart, Arbeitsspeicher, Last, zwölf RAM-Prüfungen und `upgrade-faults` mit Schema 10 bestanden. `manual-ui` scheiterte zuerst, weil die Suche nach dem Feld „Rolle“ auch „Qualitätskontrolle“ traf. Die Suche im Test ist jetzt eindeutig.

**Nicht geprüft:** macOS-Bedienung, Austausch zwischen zwei echten Rechnern und Skills mit echten Modellen.

**Übernahme:** Seit dem 01.01.2027 in `main` mit [Pull Request 18](https://github.com/umutlocke/NEXUS/pull/18), Commit 144d061. [Lauf auf drei Plattformen](https://github.com/umutlocke/NEXUS/actions/runs/53192378157) vor der Übernahme bestanden.

## Etappe 16 · J11d Sicherung der Skills

`freebuff/j11d-skill-backup` (e270482). Der einzige Konflikt in `ui/board.tsx` betraf nur die Formatierung.

| Prüfpunkt | Ergebnis |
|---|---|
| Format | Bleibt 2. Format 1 und Sicherungen nur mit Austauschbestand bleiben lesbar. Keine neue Formatnummer nötig, weil ältere Stände Sicherungen mit Skills klar ablehnen |
| Schema 10 | Keine weiteren gespeicherten Felder, daher keine neue Nummer |
| Vollständigkeit | Eigene, archivierte und abgeschaltete Skills, Verlauf und Austauschbestand kommen bytegleich zurück, auch in der laufenden App geprüft |
| Installationskennung | Bleibt erhalten, auch auf einem zweiten Rechner. Sie zeigt nur die Herkunft |
| Windows-Sperre, Junctions, harte Links | Mit echter Sperre und echten Verknüpfungen geprüft |
| Größter erlaubter Bestand | 2.101 Dateien in etwa 7 Sekunden, das Fenster steht dabei bis zu 1,3 Sekunden |

**Bei der Integration behoben:**

- Eine `desktop.ini` oder `.DS_Store` im Skill-Ordner blockierte jede Sicherung und damit das nächste Upgrade. Dasselbe galt für Reste nach einem Absturz beim Archivieren oder Speichern.
- Eine kurze Windows-Sperre einer Skill-Datei ließ das Upgrade sofort scheitern, statt zu warten.
- Meldungen nannten den betroffenen Skill nicht.

**Tests unter Windows, lokal:** Build, 876 Tests, 34 Programmtests, Start, Neustart, Arbeitsspeicher, Last, zwölf RAM-Prüfungen und `upgrade-faults` bestanden. Zwei Läufe der Unit-Tests scheiterten vorher mit 29 und 23 Zeitüberschreitungen in Tests, die Git, Prozesse oder Dateisperren verwenden. Der Rechner war beim zweiten zu 100 % ausgelastet, weil andere Agenten gleichzeitig testeten. Bei 17 % Last bestand derselbe Stand vollständig. Kein Zeitlimit wurde geändert.

**Nicht geprüft:** macOS-Bedienung und die Wiederherstellung auf einem echten zweiten Rechner.

**Übernahme:** Nach der Übernahme misslang auf dem Intel-Mac zuerst der Download von Electron, die Wiederholung bestand. Seit dem 01.01.2027 in `main` mit [Pull Request 19](https://github.com/umutlocke/NEXUS/pull/19), Commit 8b316c2. [Lauf auf drei Plattformen](https://github.com/umutlocke/NEXUS/actions/runs/53197781131) vor der Übernahme bestanden.

## Etappe 17 · L07a Terminalverwaltung

`freebuff/l07a-terminal` (2b94d1e). Konflikte gab es in `core/terminals.ts` und `tests/terminal.test.ts`. Die Freigabe der Windows-Pipes aus M08 bleibt erhalten.

**Bestätigt:** Das Feld `project` beim Öffnen nimmt nur die Kennung eines freigegebenen Projekts an. Die Trennung zwischen Benutzerterminals und dem Notstopp aus M05 ist unverändert.

**Bei der Integration behoben:** Die Ansicht war vorher nie in der App geöffnet worden.

- Geteilte Terminals schrumpften auf eine Zeile. Die Sitzungsübersicht erbte Abstände der Seitenbereiche und nahm den Terminals den Platz.
- Nach dem Schließen der Suche blieb die Markierung stehen. xterm 6.0.0 zeichnet sie nach einer Größenänderung erneut.
- Die Abfrage nach WSL konnte den Programmstart bis zu drei Sekunden aufhalten. Sie läuft jetzt beim ersten Öffnen des Terminals im Hintergrund.
- Freigegebene Ordner von anderen Seiten fehlten in der Auswahl bis zum Neustart.
- Der Projektordner wird jetzt direkt übergeben statt über eine globale Registrierung in `core/terminal-projects.ts`.

**Tests unter Windows, lokal:** Build, 890 Tests, 35 Oberflächentests, darunter neu `terminal-ui`, dazu Start, Neustart, Arbeitsspeicher, Last und zwölf RAM-Prüfungen bestanden. `upgrade-faults` ist nicht wiederholt, weil L07a den Profilstart nicht ändert. GitHub Actions: siehe Übernahme.

**Testdialoge:** Rückfragen der Seite erschienen bei Oberflächentests als sichtbare Windows-Dialoge. `tests/quiet.mjs` verhindert das, die Tests beantworten die Rückfragen weiterhin. In acht Minuten mit acht Oberflächentests ging kein Dialog von NEXUS mehr auf. Neue Tests mit `page.on('dialog')` rufen direkt nach dem Start `quiet(app)` auf.

**Nicht geprüft:** macOS-Bedienung, Fish und ein WSL-Terminal in der App. Der Aufruf mit Startordner ist für WSL einzeln geprüft.

**Übernahme:** Seit dem 01.01.2027 in `main` mit [Pull Request 20](https://github.com/umutlocke/NEXUS/pull/20), Commit ea19156. [Lauf auf drei Plattformen](https://github.com/umutlocke/NEXUS/actions/runs/53202852325) vor der Übernahme bestanden.

## Etappe 18 · Lokale KI und Prozesssicherheit

`claude/lokale-ki-fehler` (747dd61), `claude/local-ai-benchmark` (6142684) und `claude/m05b-prozesssicherheit` (9bb223a), alle ohne Konflikt auf Etappe 17.

| Prüfpunkt | Ergebnis |
|---|---|
| Schema und IPC | Unverändert. Die Unterprozesse stehen in der vorhandenen Tabelle `processes` |
| Schutz fremder Prozesse | Beendet wird nur mit nachgewiesener Herkunft und erneutem Vergleich der Startzeit |
| Benutzerterminals | Bleiben vom Notstopp ausgenommen, auch mit L07a |
| Wiederholung lokaler Modelle | Entfällt nur bei Zeitüberschreitung, Kürzung und eindeutig gemeldetem Speichermangel |
| Benchmark | Nur Werkzeuge und künstliche Dienste, kein Programmcode und kein Modellaufruf im Standardtest |

**Plattformen:** `claude/m05b-prozesssicherheit` bestand vorab auf [drei Plattformen](https://github.com/umutlocke/NEXUS/actions/runs/53199363289), damit laufen die neuen Prozesstests auch auf macOS.

**Tests unter Windows, lokal:** Build, 931 Tests, 35 Oberflächentests, Start, Neustart, Arbeitsspeicher, Last und zwölf RAM-Prüfungen bestanden. Nach der Korrektur unten sind `chat-ui`, `manual-ui`, `queue-ui`, `fallback-restart-ui`, RAM-Prüfungen und alle Unit-Tests wiederholt, die übrigen Oberflächentests liefen davor. Der erste vollständige Lauf der Unit-Tests bestand. Zwei weitere scheiterten an denselben zwei Tests, die viele Git-Programme starten (`vault-export`, `worktrees`), mit 5,5 bis 9,1 Sekunden bei einem Limit von 5. Auf dem Rechner lief inzwischen ein Spiel. Mit vier statt allen Testprozessen bestand der Lauf vollständig, die beiden Dateien bestanden auch dreimal einzeln. Der betroffene Worktree-Test braucht mit dem Code von `main` 2,3 und hier 2,5 Sekunden. Kein Zeitlimit wurde geändert.

**Bei der Integration behoben:** Meldet ein lokaler Dienst einen Fehler und hält die Verbindung offen, wartete NEXUS seit `claude/lokale-ki-fehler` auf das Ende des Fehlertexts, bei Aufträgen bis zu drei Minuten. Jetzt liest NEXUS höchstens eine Sekunde und nutzt, was bis dahin da ist. Gefunden durch `tests/ram-checks.mjs`, abgesichert in `tests/local-errors.test.ts`.

**Nicht geprüft:** Echte lokale Modelle, ein Prozess mit höheren Rechten, ein echter hängender Git-Abruf.

**Entscheidung offen:** Ein Unterprozess, dessen Zwischenprozess nur Augenblicke lebte, bleibt unerkannt (P5). Empfehlung: für Beta 8 als bekannte Grenze hinnehmen.

**Übernahme:** Seit dem 01.01.2027 in `main` mit [Pull Request 21](https://github.com/umutlocke/NEXUS/pull/21), Commit 9d1b1fd. [Lauf auf drei Plattformen](https://github.com/umutlocke/NEXUS/actions/runs/53208788519) vor der Übernahme bestanden.

## Etappe 19 · Startseite, Updates und Werkzeugkern

`claude/n03-n05-release-integration` (6593081) und `codex/k12-werkzeuge` (bc8a68c). Einziger Konflikt: zwei Importzeilen in `core/main.ts`.

**Bei der Integration angepasst:**

- Update und Neustart warten jetzt auch auf die Nachkontrolle beendeter Programme aus M05b (`processes.busy`).
- Der Hinweis vor der Installation nennt neben der Datenbank eigene Skills und Austauschbestand.

| Prüfpunkt | Ergebnis |
|---|---|
| Schema und Abhängigkeiten | Unverändert |
| IPC | `releasePage`, `update-app` und `restartApp` nehmen nur feste Werte an, keine Adressen |
| Notstopp | Bricht das Update in jeder Phase ab |
| Sicherung vor dem Update | Nutzt `saveProfile` und `verifyProfile`, enthält damit auch Skills und Austauschbestand |
| Release-Workflow | Probelauf nur mit Leserechten. Entwurf ohne `NEXUS_SIGNING_ENABLED` gesperrt, die Variable ist nicht gesetzt |
| K12a | Zwei lesende Werkzeuge, nirgends angeschlossen. Kein Prozess und kein Netzwerk |

**Tests unter Windows, lokal:** Build, 943 Tests (mit vier Testprozessen), 37 Oberflächentests, darunter neu `landing-ui` und `update-ui`, dazu Start, Neustart, Arbeitsspeicher, Last und zwölf RAM-Prüfungen bestanden. Paket, Neustart und Upgrade prüfte die Upgrade-Matrix am gebauten Programm.

**Nicht geprüft:** Update zwischen zwei echt signierten Versionen, Notarisierung, Bedienung der Startseite auf einem Mac.

**Übernahme:** Pull Request [22](https://github.com/umutlocke/NEXUS/pull/22), `main` aef8322. Alle drei Plattformen grün, vor und nach der Übernahme.

**Upgrade-Matrix mit Schema 10:** 20 von 20 Ausgangsständen bestanden, Einzelheiten im [Bereitschaftsbericht](BETA8-BEREITSCHAFT.md#upgrade-matrix-mit-schema-10).

## Offen nach Etappe 19

- **Upgrade-Matrix:** Mit Schema 10 bestanden. Nach dem Setzen der Versionsnummer in Auszügen wiederholen, nach jedem neuen Schema vollständig.
- **Schema:** Die nächste freie Nummer ist 11, voraussichtlich für J12.
- **Versionsnummer:** 0.9.0-beta.8 ist beschlossen. Gesetzt wird sie erst, wenn alle dafür vorgesehenen Branches integriert sind.
- **M08:** Abnahme auf macOS fehlt, D4 ist zurückgestellt.
- **Formatierung:** Dateien aus K10, K11 und J11 sind nicht mit Prettier formatiert. Das folgt in einem eigenen Commit vor der Beta 8, damit laufende Branches keine unnötigen Konflikte bekommen.
- **Vault-Abgleich unter Windows:** `install-vault-sync.ps1` registriert eine Hintergrundaufgabe, deren Terminalfenster kurz aufblinken und den Fokus nehmen kann. Die dauerhafte Korrektur läuft getrennt. Bis dahin die Aufgaben auf bereits umgestellten Rechnern nicht löschen oder neu einrichten. Ist die Aufgabe noch vorhanden, bricht das Skript ohne Änderung ab.
- **J08:** Die fehlenden Dateien sind nachgereicht und noch nicht geprüft. Bis zur Integration laufen Verweise aus dem Verlauf von Freebuff 2 auf `docs/uebergaben/J08.md` ins Leere.
- **Testaussetzer:** Zwei Meldungen von Claude 3 sind nicht erklärt. `emergency-ui` hing einmal 330 Sekunden, und ein gefilterter Lauf von `npm test` nannte 478 von 494 Tests ohne sichtbaren Fehlschlag.
