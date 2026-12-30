---
typ: entscheidungen
agent: Freebuff-1
plattform: Freebuff
zeitraum_start: 2026-12-27
zeitraum_ende: 2026-12-29
erstellt: 2026-12-29
aktualisiert: 2026-12-29
quellen:
  - "Chatverlauf Freebuff-1"
  - "docs/entwicklung/HANDOVER.md, docs/entwicklung/ARCHITECTURE.md, SECURITY.md"
  - "docs/reviews/INTEGRATION-2026-12-29.md, docs/ki-agenten/FREEBUFF.md"
tags:
  - nexus
  - agentenverlauf
  - freebuff-1
  - entscheidungen
---
# Entscheidungen · Freebuff-1

Jede Entscheidung nennt Anlass, Wahl, Begründung und verworfene Alternativen. Die zugehörigen Aufgaben stehen unter [[INDEX]].

## D-01 · Git-Status im Hauptprozess, ohne Shell und ohne Netz (J01)

- **Anlass:** J01 sollte den Status registrierter Projekte lesen, ohne dass die Oberfläche oder Modelltexte Git beeinflussen können.
- **Wahl:** Eigenes Modul `core/git.ts`, feste Argumentliste, `shell: false`, bereinigte Git-Umgebung, Porcelain v2 mit NUL-Trennung, Zugriff nur über registrierte Projekt-ID; keine Schreibbefehle.
- **Begründung:** Vertrauenswürdige lokale Repositories, keine Shell-Injektion, prüfbare Parser-Ausgabe; Schreiben bleibt späteren, ausdrücklich abgesicherten Schritten vorbehalten.
- **Verworfen:** Git über die Shell oder rohe Textausgabe; Analyse im Renderer mit Node-Zugriff.
- **Beleg:** [[Aufgaben/J01]], [HANDOVER.md](../../entwicklung/HANDOVER.md).

## D-02 · Diff ohne externe Helfer und mit Grenzen (J02)

- **Anlass:** Die Git-Ansicht sollte Änderungen anzeigen, ohne dass benutzerdefinierte Diff-Werkzeuge oder Textkonverter Programme ausführen.
- **Wahl:** `--no-ext-diff --no-textconv --no-color --no-pager`, `GIT_LITERAL_PATHSPECS=1`, Binärerkennung, Kürzung ab 512 KiB, beide Pfade bei Umbenennungen.
- **Begründung:** Schutz vor Codeausführung über Git-Konfiguration und Repo-Dateien; begrenzte Datenmengen für die Oberfläche.
- **Verworfen:** Standard-Diff mit externen Helfern; vollständige Diffs ohne Obergrenze.
- **Beleg:** [[Aufgaben/J02]].

## D-03 · Einzelrechte standardmäßig verboten, Entscheidung im Hauptprozess (M01/M02)

- **Anlass:** Rechte mussten für Dateien, Terminal, Prozesse, Netzwerk, Git, Installation, Kontakt, Delegation, Wissen und bezahlte Modelle einzeln steuerbar werden.
- **Wahl:** 15 Einzelrechte; die elf neuen stehen auf **verboten**, bestehende Positionen erhalten keine stillen Freigaben. `core/rights.ts` entscheidet je Rolle und Projekt (`project_rights`); ein Verbot wirkt auch bei direktem IPC-Aufruf.
- **Begründung:** Minimale Standardrechte, zentrale Durchsetzung statt reiner Oberflächenkontrolle, Erhalt alter Profile.
- **Verworfen:** Pauschalfreigaben für bestehende Rollen; Rechteprüfung nur in der Oberfläche.
- **Beleg:** [[Aufgaben/M01]], [[Aufgaben/M02]].

## D-04 · Datei- und Projektgrenzen mit Identitätsprüfung (M02)

- **Anlass:** Ein Projektwechsel oder ausgetauschter Ordner durfte nicht auf fremde Dateien oder fremde Git-Daten zugreifen.
- **Wahl:** Projektidentität vor und nach jedem Git-Aufruf prüfen; `.git`-Dateien nur mit Ziel innerhalb des Projekts und ohne Verknüpfungen folgen; weitere Schlüssel- und Sondermerkmale sperren. Die Benutzer-Shell bleibt getrennt.
- **Begründung:** Schutz vor Symlink- und TOCTOU-Angriffen über den Projektordner; klare Trennung zur freien Benutzershell.
- **Verworfen:** Auflösen von Verknüpfungen in fremde Pfade; gemeinsame Shell für Agenten und Benutzer.
- **Beleg:** [[Aufgaben/M02]].

## D-05 · Klonen nur aus freigegebenen Quellen in leere Ordner (J03)

- **Anlass:** Repository-Adressen und Zielordner stammen aus der Oberfläche und sind unzuverlässige Eingaben.
- **Wahl:** Nur HTTPS, SSH, SCP-Form und absolute lokale Pfade; keine Zugangsdaten in der Adresse, kein `http`, `file`, relative Pfade, führende `-`, Query/Fragment oder Steuerzeichen. Ziel muss ein vorhandener, leerer Ordner sein. Klon mit `--no-recurse-submodules`, `submodule.recurse=false`, Systemanmeldung, `GIT_TERMINAL_PROMPT=0`, 5-Minuten-Limit und Abbruch des Prozessbaums. Das Ergebnis wird schreibgeschützt registriert.
- **Begründung:** Keine eingebetteten Geheimnisse, keine automatischen Submodule, keine Beschädigung belegter Ordner; Anmeldung bleibt beim System.
- **Verworfene Wege:** Kostenlose oder relative Pfade als Ziel; automatische Submodule; Tokens in der URL. Unvollständige Zielordner nach Abbruch werden bewusst nicht automatisch gelöscht, sondern als Grenze dokumentiert.
- **Beleg:** [[Aufgaben/J03]].

## D-06 · Vormerken und Commit nur nach zweistufiger Bestätigung (J04, R2)

- **Anlass:** Fremde vorgemerkte Dateien, sensible Namen und nachträgliche Indexänderungen durften keinen falschen Commit erzeugen.
- **Wahl:** Index vor und nach der Auswahl vergleichen; fremde Vormerkungen und sensible Namen melden; Hooks als mögliche Codeausführung behandeln. Nach R2 bindet die Vorschau Projekt, HEAD und exakte Indexeinträge mit Modus und beiden Umbenennungsseiten an einen isolierten Baum. Commit per `commit-tree` und CAS-Update ohne Zurücksetzen des echten Index; Schreiboperationen je Repository serialisiert; fremde Teilvormerkungen bleiben erhalten.
- **Begründung:** Der bestätigte Inhalt ist genau der committete Inhalt; Abbruch und parallele Vormerkungen zerstören nichts.
- **Verworfen:** Commit direkt aus dem veränderlichen Index; Zurücksetzen des Index mit `git add`/`commit`; Abschwächung der Bestätigung.
- **Beleg:** [[Aufgaben/J04]], [[Aufgaben/R2]].

## D-07 · Keine versteckte Ablage bei Branchwechseln (J05, R1, R6)

- **Anlass:** Nicht gesicherte Änderungen und ignorierte Dateien durften beim Wechsel nicht verloren gehen.
- **Wahl:** Wechsel nur bei sauberem Arbeitsbaum und Index und ohne ungespeicherten Editorentwurf; kein `stash`, kein `autostash`, keine automatische Bereinigung. Nach R1 `--no-overwrite-ignore` und Abbruch bei Kollision oder fehlender Option. Nach R6 volle Referenzen `%(refname)` und `%(upstream)` statt mehrdeutiger Kurzformen.
- **Begründung:** Der aktive Stand bleibt erhalten; Branch- und Tag-Namen mit identischem Namen werden korrekt getrennt.
- **Verworfen:** Automatisches Verstecken oder Überschreiben lokaler Dateien; Auflösung mehrdeutiger Namen über `refname:short`.
- **Beleg:** [[Aufgaben/J05]], [[Aufgaben/R1]], [[Aufgaben/R6]].

## D-08 · Netzwerkgit nur mit Sitzungsfreigabe, Systemanmeldung und engen Optionen (J06, J07)

- **Anlass:** Fetch, Pull und Push sind schreibende beziehungsweise netzgebundene Vorgänge und benötigen dieselben Grenzen wie Dateischreiben.
- **Wahl:** Bindung an **Bearbeiten erlauben** im Hauptprozess; gesperrt während Klon oder aktivem Agentenauftrag; je Repository serialisiert. Systemanmeldung (globale Konfiguration, `GIT_TERMINAL_PROMPT=0`), nur HTTPS, SSH und lokale Pfade, keine Tags, Submodule, Hooks, Signatur oder Wartung, 120-s-Limit. Fast-forward nur bei sauberem Stand per `merge --ff-only --no-edit --no-verify --no-autostash --no-overwrite-ignore`; Push mit explizitem RefSpec ohne `+` und ohne `--force`.
- **Begründung:** Keine stillen Netzaktionen oder Codeausführungen, klare Fehler ohne Datenverlust.
- **Verworfen:** Automatische Zusammenführung oder Ablage; Force-Push; Netzaufrufe ohne Freigabe. R5 band zusätzlich das Klonziel an die native Auswahl mit Pfad und Verzeichnisidentität.
- **Beleg:** [[Aufgaben/J06]], [[Aufgaben/J07]], [[Aufgaben/R5]].

## D-09 · Git-Netzlogik und Git-Reiter auslagern (J07, J06)

- **Anlass:** `core/git.ts`, `ui/workspace.tsx` und die gemeinsamen Dokumente wuchsen über die Upload-Grenze der GitHub-Schnittstelle (ca. 60 KB je Aufruf) und wurden parallel von anderen Aufgaben berührt.
- **Wahl:** Netzfunktionen nach `core/git-remote.ts` (Klasse `GitRemote`), Git-Reiter nach `ui/git-tab.tsx`; `Git` delegiert, `ui/workspace.tsx` bettet ein. Für J06 wurden die neuen Tests in `tests/clone.test.ts` gelegt und HANDOVER/UMSETZUNG in Haupt- und Archivdateien geteilt.
- **Begründung:** Kleinere Uploads, weniger Konflikte bei paralleler Arbeit, klarere Zuständigkeit; Verhalten und DOM-Struktur blieben gleich.
- **Verworfen:** Alles in einer Großdatei lassen; Tests aus Größen- oder Zeitgründen abschwächen.
- **Beleg:** [[Aufgaben/J06]], [[Aufgaben/J07]].

## D-10 · Push-Vorschau bindet die Bestätigung an den frischen Stand (J07)

- **Anlass:** Zwischen Vorschau und Ausführung konnten Branch, HEAD, Remote-Adresse, Ziel-Branch oder Anzahl ausgehender Commits wechseln.
- **Wahl:** Die einmalige Bestätigung bindet Projekt-ID, Root, Branch, HEAD, Remote, Adresse, Ziel-Branch, RefSpec, Remote-Tracking-Commit und Anzahl; `gitPush` prüft erneut und verwirft bei Abweichung. Nach Erfolg vergleicht `ls-remote --refs` die Remote-Commit-ID mit dem gepushten Commit. Ohne Upstream wird der gleichnamige Remote-Branch mit `--set-upstream` eingerichtet.
- **Begründung:** Kein Push an ein anderes Ziel als angezeigt; nur ein tatsächlich bestätigter Remote-Stand gilt als Erfolg. Bei Abweisung bleiben lokaler Commit, Index, Arbeitsbaum und Entwürfe erhalten.
- **Verworfen:** Push allein auf Basis der angezeigten Angaben; Erfolgsmeldung nur aus dem Exit-Code; Kraftakt mit `--force`.
- **Beleg:** [[Aufgaben/J07]].

## D-11 · Notstopp- und Konfigurationsschutz für Netzgit übernehmen (J07-Integration)

- **Anlass:** J07 war vor M05/M06 begonnen worden; die ausgelagerten Netzfunktionen hätten sonst die neuen Prüfungen umgangen (u. a. `remote.origin.receivepack` und `pushurl`).
- **Wahl:** Im Integrationsschritt [0e355397470c](https://github.com/umutlocke/NEXUS/commit/0e355397470cdf1695f042819d1d692b3a234704) · [[Git-Verlauf/0e355397470c]]: `inspect` mit `network`/`writes`, `gitProgram`, `processes.spawn` mit `network`, `processes.guard()` vor Branchwechsel, Merge, Commit und Push, `git-push` in `starting`; frische Prüfung auf `receivepack` und `pushurl`, sichtbare Ersetzung unsichtbarer Zeichen in Commit-Nachrichten. Die `descends`-Fassung von `main` blieb erhalten.
- **Begründung:** Die J07-Abrundung von `began` hätte den Schutz unter Windows gelockert; die Integrationsfassung erhält beide Schutzziele.
- **Verworfene Wege:** J07-Fassung von `core/processes.ts` übernehmen; Prüfungen nur in der Oberfläche ergänzen.
- **Beleg:** [[Uebergaben/2026-12-29-J07-Integration]], [Integrationsbericht](../../reviews/INTEGRATION-2026-12-29.md).

## D-12 · R2 als Sicherheitsfix statt reiner Testanpassung (Gegenprüfung)

- **Anlass:** Der Prüfbericht stufte R1 und R2 als kritisch ein.
- **Wahl:** Erst Regressionstests, die gegen den alten Stand fehlschlagen, dann Ursachenbehebung; keine Assertion entfernt oder abgeschwächt. Die Modusprüfung setzt den Modus nach dem Windows-Befund direkt im Index, statt sich auf `chmod` zu verlassen.
- **Begründung:** Die Tests sollen künftig genau den Fehler finden; plattformabhängige Vorbereitung war die Ursache des Windows-Fehlschlags.
- **Verworfen:** Höhere Zeitlimits oder gelockerte Erwartungen; Fehler nur dokumentieren.
- **Beleg:** [[Aufgaben/R1]], [[Aufgaben/R2]], [[Aufgaben/R7]].

## D-13 · R7: Prozess sicher beenden und nur eigene temporäre Ordner entfernen

- **Anlass:** Nach Ausgabelimit lief der Git-Prozess weiter; temporäre Indexordner konnten liegen bleiben.
- **Wahl:** `spawn` statt `execFile`, stdout-Begrenzung und stderr-Begrenzung auf 64 KiB, SIGTERM, nach 200 ms SIGKILL, Warten auf `exit` und `close`. Temporäre Ordner nur direkt unter dem kanonischen `tmpdir` und ohne Links entfernen; höchstens 8 Wiederholungen bei EPERM/EACCES/EBUSY/ENOTEMPTY, danach klare Fehlermeldung.
- **Begründung:** Keine fremden Verzeichnisse löschen, keine hängenden Prozesse, Fehler nicht verschlucken. Unter Linux lief der Regressionstest fünfmal; Windows bestätigte 7 von 7 Läufen später; die macOS-Wiederholungsserie steht aus.
- **Verworfen:** Weiter `execFile` mit Hoffnung auf rechtzeitiges Ende; pauschales Löschen aller `nexus-*`-Ordner.
- **Beleg:** [[Aufgaben/R7]].

## D-14 · J07 sichern statt weiter mit main zu synchronisieren

- **Anlass:** Der Benutzer stoppte die wiederholten Synchronisierungsversuche, weil der entfernte `main`-Stand mehrfach weiterlief.
- **Wahl:** Eigener Branch `freebuff/j07-push` auf Basis 973d799 mit drei Commits (Code, Tests, Doku), lokaler Snapshot `d7c033fac25209ac6d679cf096758a1bc70bec66`, kein Force-Push. Veröffentlichung über die GitHub-API-Integration, weil der Runner keinen Git-Schreibzugang hat. ZIP-Fallback war erlaubt, wurde aber nicht gebraucht; fehlgeschlagene Übertragungen höchstens einmal wiederholen.
- **Begründung:** Die Arbeit bleibt vollständig und prüfbar erhalten; die Integration übernimmt ein anderer Agent. Die Trennung der Commits macht Code, Tests und Doku nachvollziehbar.
- **Verworfene Wege:** Weiterer Merge-Zyklus; Force-Push; ZIP ohne Not.
- **Beleg:** [[Aufgaben/J07]], [[Uebergaben/2026-12-29-J07-Integration]].

## D-15 · Kennzeichnung statt offiziellem Chat-Export

- **Anlass:** Für Freebuff gibt es in dieser Sitzung keinen offiziell unterstützten Export des vollständigen Chats als Markdown-Datei.
- **Wahl:** `NEXUS-1.md` als ausdrücklich gekennzeichnete, bereinigte chronologische Rekonstruktion aus sichtbaren Chatnachrichten und Repo-Dokumenten; Ablage nur separat im Arbeitsordner, nicht auf GitHub. Die Wissensdokumentation liegt bereinigt unter `docs/agentenverlauf/Freebuff-1/`.
- **Begründung:** Keine erfundenen Verlaufsdetails, keine unbereinigten Chatverläufe auf GitHub, klare Trennung zwischen Chatquelle und Repositoryquelle. Für Codex' lokale Archivierung ist die Ablage als `NEXUS-1.md` in `Dokumente/NEXUS Freebuff Import` vorgesehen (Branch `codex/obsidian-chats`, nicht in `main`).
- **Verworfen:** Unbereinigte Chatverläufe oder Toolausgaben veröffentlichen; einen offiziellen Export vortäuschen.
- **Beleg:** [[Aufgaben/DOKU-01]], [[Uebergaben/2026-12-29-Agentenverlauf]].

## D-16 · Dokumentation auf eigenem Branch, zentrale Dokumente unverändert

- **Anlass:** Die Branch-Strategie ab 29.12.2026 verlangt Aufgabenbranches und Pull Requests; zentrale Dokumente ändert nur der Integrationsverantwortliche.
- **Wahl:** Neuer Branch `freebuff/agentenverlauf` auf Basis von `main` 1b2f06a; ausschließlich neue Dateien unter `docs/agentenverlauf/Freebuff-1/`; keine Änderung an `FREEBUFF.md`, an zentralen Dokumenten oder an bestehenden Vault-Dateien.
- **Begründung:** Keine Konflikte mit parallelen Agenten; die Vault-Synchronisierung übernimmt neue Markdown-Dateien aus `docs/`; die zentrale Aufgabenliste bleibt verbindlich.
- **Verworfen:** Direkt auf `main` schreiben; `FREEBUFF.md` als zweite Aufgabenliste fortschreiben; `docs/README.md` eigenmächtig ändern (zentrales Dokument).
- **Beleg:** [[Aufgaben/DOKU-01]], [[Uebergaben/2026-12-29-Agentenverlauf]].
