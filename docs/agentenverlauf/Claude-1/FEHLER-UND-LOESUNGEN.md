---
titel: "Fehler und Lösungen von Claude-1"
typ: fehler
agent: Claude-1
chat: NEXUS 1
kennungen: [N01, M03, M04, M05, M06, J07, OB01]
status: laufend
von: 2026-12-28
bis: 2026-12-30
aktualisiert: 2026-12-30
tags: [nexus, agentenverlauf, claude-1]
---

# Fehler und Lösungen von Claude-1

Zurück zum [Index](INDEX.md).

## Sicherheitslücken

| Fund | Folge | Lösung | Beleg |
|---|---|---|---|
| Delegationsrecht wurde nicht abgefragt | Chat-Ketten liefen trotz Verbot | Prüfung vor Übergabe und Modellwechsel | [d89af87](https://github.com/umutlocke/NEXUS/commit/d89af8719476b4165e184e4c254d76cc4db598f9) · [[Git-Verlauf/d89af8719476]] |
| Bildwerkzeug von Codex | Bilddateien außerhalb des Arbeitsordners lesbar | Werkzeuge abgeschaltet, Probe `test:codex-tools` | [5b40ceb](https://github.com/umutlocke/NEXUS/commit/5b40cebc0c59f4fc95a01306d5a0bb89ccb4b202) · [[Git-Verlauf/5b40cebc0c59]] |
| Filter, `uploadpack`, `sshCommand` in der Git-Konfiguration | Fremde Programme liefen beim Anzeigen oder Abrufen | Prüfung vor jeder Git-Aktion | [30a831e](https://github.com/umutlocke/NEXUS/commit/30a831ec7e5c3ad2028deb1a14144244e197d3ac) · [[Git-Verlauf/30a831ec7e5c]] |
| `git.exe` im Projektordner | Windows bevorzugte sie | Git nur aus absoluten Ordnern des Suchpfads | [30a831e](https://github.com/umutlocke/NEXUS/commit/30a831ec7e5c3ad2028deb1a14144244e197d3ac) · [[Git-Verlauf/30a831ec7e5c]] |
| `core.worktree` und verknüpfte Ordner | Dateien außerhalb des Projekts sichtbar | Fester Projektordner, Verknüpfungen gesperrt | [30a831e](https://github.com/umutlocke/NEXUS/commit/30a831ec7e5c3ad2028deb1a14144244e197d3ac) · [[Git-Verlauf/30a831ec7e5c]] |
| Lange Texte aus `sk-`-Teilen | Schlüsselsuche blockierte bis zu 42 Sekunden | Begrenzte Vorausschau, unter einer Sekunde | [30a831e](https://github.com/umutlocke/NEXUS/commit/30a831ec7e5c3ad2028deb1a14144244e197d3ac) · [[Git-Verlauf/30a831ec7e5c]] |
| Unsichtbare Zeichen in Importen | Täuschende Namen in Freigaben | Abgewiesen | [30a831e](https://github.com/umutlocke/NEXUS/commit/30a831ec7e5c3ad2028deb1a14144244e197d3ac) · [[Git-Verlauf/30a831ec7e5c]] |
| Auslöser in fremden Sicherungen | Rechte nach dem Zurückspielen änderbar | Sicherung abgewiesen | [30a831e](https://github.com/umutlocke/NEXUS/commit/30a831ec7e5c3ad2028deb1a14144244e197d3ac) · [[Git-Verlauf/30a831ec7e5c]] |
| `receivepack` beim Push (J07) | Fremdes Programm lief | Projekt abgelehnt | [0e35539](https://github.com/umutlocke/NEXUS/commit/0e355397470cdf1695f042819d1d692b3a234704) · [[Git-Verlauf/0e355397470c]] |
| `pushurl` (J07) | Push an ein anderes als das bestätigte Ziel | Bestätigung an das echte Ziel gebunden | [0e35539](https://github.com/umutlocke/NEXUS/commit/0e355397470cdf1695f042819d1d692b3a234704) · [[Git-Verlauf/0e355397470c]] |
| Unsichtbare Zeichen in Commit-Titeln (J07) | Verfälschte Push-Vorschau | Sichtbar ersetzt | [0e35539](https://github.com/umutlocke/NEXUS/commit/0e355397470cdf1695f042819d1d692b3a234704) · [[Git-Verlauf/0e355397470c]] |
| Versteckte Zeichen in Obsidian-Notizen | Unsichtbarer Text ging an das Modell | Abgelehnt, auch im Hauptprozess | [4cf06a8](https://github.com/umutlocke/NEXUS/commit/4cf06a8e0012698bfde84c82b71e02b7c42addd8) · [[Git-Verlauf/4cf06a8e0012]] |
| Rückfrage bei Notizen | Dialog nannte „Frühere Nachrichten“ | Nennt die Obsidian-Notiz | [4cf06a8](https://github.com/umutlocke/NEXUS/commit/4cf06a8e0012698bfde84c82b71e02b7c42addd8) · [[Git-Verlauf/4cf06a8e0012]] |
| Vault im Git-Ordner | Private Notizen hätten in einen Commit gelangen können | Export lehnt ab | [4cf06a8](https://github.com/umutlocke/NEXUS/commit/4cf06a8e0012698bfde84c82b71e02b7c42addd8) · [[Git-Verlauf/4cf06a8e0012]] |

## Technische Fehler

| Symptom | Ursache | Lösung | Beleg |
|---|---|---|---|
| `smoke` lief in ein Zeitlimit | T3 hatte ein weiteres Auswahlfeld davor eingefügt | Feld über Beschriftung wählen | [f54082e](https://github.com/umutlocke/NEXUS/commit/f54082e0198496d9bfa536464223863622461f7e) · [[Git-Verlauf/f54082e01984]] |
| „CLI fehlt“ trotz Codex aus dem Store | Nur das Startskript kannte den Store-Pfad | Suche im Programm | [340616d](https://github.com/umutlocke/NEXUS/commit/340616dffa6e1eec9465ba66315df5e7eaaf3ab3) · [[Git-Verlauf/340616dffa6e]] |
| Textreste nach dem Löschen | SQLite kopiert beim Umsortieren in weiter genutzte Seiten | `VACUUM` | [72ec82b](https://github.com/umutlocke/NEXUS/commit/72ec82b91412e4dd7021ee6d25591fb25c0a61a1) · [[Git-Verlauf/72ec82b91412]] |
| Schließen über die Seite umging den Schutz der Sicherung im Test | `window.close()` löst das Ereignis nicht aus | Test schließt das Fenster über Electron | [b94a94f](https://github.com/umutlocke/NEXUS/commit/b94a94f7c1bf2f2dadc6a828ec06dce2b4dabeff) · [[Git-Verlauf/b94a94f7c1bf]] |
| Zwischenablage und Schlüsselspeicher lieferten nichts | In Electron 45 asynchron | Schnittstelle asynchron | [af55618](https://github.com/umutlocke/NEXUS/commit/af5561804a815eb058f7697b7354390c38ea8717) · [[Git-Verlauf/af5561804a81]] |
| Löschtest überschritt das Zeitlimit | 300 einzelne Transaktionen | Eine Transaktion. Behoben von NEXUS 3 | [44c9e1e](https://github.com/umutlocke/NEXUS/commit/44c9e1e80189d0bb72d8074960eb1a028dcafd3d) · [[Git-Verlauf/44c9e1e80189]] |
| Verwaiste Prozesse auf macOS nicht erkannt | `ps` liefert nur ganze Sekunden | Zwei Sekunden Toleranz. Behoben von NEXUS 3 | [9337191](https://github.com/umutlocke/NEXUS/commit/93371912fb3653517443bdc56d5bb4dc9b18e2e2) · [[Git-Verlauf/93371912fb36]] |
| Git-Tests überschritten fünf Sekunden | Bis zu 64 Git-Prozesse je Test, durch M06 einer mehr je Aktion | Vorbereitung kopieren. Behoben von NEXUS 3 | [a4b4b80](https://github.com/umutlocke/NEXUS/commit/a4b4b8093f6d56635d2c12f6dae8eb1242eb71f2) · [[Git-Verlauf/a4b4b8093f6d]] |

## Fehlversuche und eigene Irrtümer

- **Arbeit im gemeinsamen Ordner.** Zu Beginn von M03 kollidierte eine Änderung in `core/history.ts` mit Codex. Nur die eigenen Zeilen wurden entfernt, danach eigener Worktree.
- **Pauschale 20 Sekunden.** In M06 für drei Testdateien gesetzt. Der Benutzer hatte das für die parallele Aufgabe ausgeschlossen, was hier nicht bekannt war. Entfernt mit [a6beff3](https://github.com/umutlocke/NEXUS/commit/a6beff31e402cc774606d50a867ae53dd182dcac) · [[Git-Verlauf/a6beff31e402]].
- **Eigene Wettlaufbedingung in M06.** Die erste Fassung löschte die gespeicherte Filterliste vor dem Neulesen. Gleichzeitige Aktionen hätten Filter ausführen können. Vor der Veröffentlichung behoben.
- **Zu strenger Befund.** Die Freigabematrix bewertete das Board zunächst als Delegation durch Agenten. Korrigiert mit [d89af87](https://github.com/umutlocke/NEXUS/commit/d89af8719476b4165e184e4c254d76cc4db598f9) · [[Git-Verlauf/d89af8719476]].
- **Falscher Verdacht.** `view_image` liest nur Bilder, keine Textdateien.
- **Git LFS im README.** Beim Zusammenführen von J07 ging ein Satz verloren und wurde vor dem Commit wieder eingesetzt.
- **K01 in der Bestandsaufnahme.** Zunächst wurde angenommen, dass kein Commit die Kennung im Titel trägt. Korrigiert auf [1b7aed6](https://github.com/umutlocke/NEXUS/commit/1b7aed6193ac3f36bfc3cf8505ba9fd34bfe215f) · [[Git-Verlauf/1b7aed6193ac]] und [12ff2da](https://github.com/umutlocke/NEXUS/commit/12ff2daa6e1089a4760019a2ccd6955bc09b27cc) · [[Git-Verlauf/12ff2daa6e10]].
- **Live-Prüfung A02.** Der erste Aufruf scheiterte am erschöpften Kontingent, die Fehleranzeige aus Q3 war dabei richtig. Der spätere Lauf endete mit Code 4 ohne Ausgabe. Ursache unbekannt, nicht wiederholt.
- **Git-Push abgelehnt.** Mehrfach waren neue Commits anderer eingetroffen. Jedes Mal zusammengeführt und erneut geprüft, nie erzwungen.

## Warteschlange M07 · 29. und 30.12.

- **Wartende Aufgabe unsichtbar.** Die Oberfläche erhielt beim Einreihen keine Meldung. Gefunden durch `queue-ui`, behoben in [deea436](https://github.com/umutlocke/NEXUS/commit/deea436b5a4c1ef0e63cc8d2e49031ff5da177b6) · [[Git-Verlauf/deea436b5a4c]].
- **Zugriff auf geschlossene Datenbank.** Ein endender Auftrag wollte beim Schließen den nächsten starten. Gefunden durch `queue-work`, behoben in [deea436](https://github.com/umutlocke/NEXUS/commit/deea436b5a4c1ef0e63cc8d2e49031ff5da177b6) · [[Git-Verlauf/deea436b5a4c]].
- **Runden doppelt gezählt.** Die Summe über alle Auslöser enthielt Vorgänger mehrfach. Jetzt zählt der höchste Stand der Kette.
- **Pausen im Test nicht steuerbar.** `node:timers/promises` folgt der Testuhr nicht. Durch eine eigene abbrechbare Pause ersetzt.
- **Zeitlimits der Git-Tests.** Vier von 418 Tests überschritten fünf Sekunden. Der unveränderte Ausgangsstand verlor in zwei Läufen neun und sieben Tests. Ein Diagnoselauf mit 30 Sekunden bestand vollständig. Auch mit den kürzeren Tests aus [12d6bb7](https://github.com/umutlocke/NEXUS/commit/12d6bb756df80a21d3e5ba51de22a2388a9d8e63) · [[Git-Verlauf/12d6bb756df8]] blieben Überschreitungen. Vermutete Ursache ist die Auslastung des Rechners, ein voller Lauf dauerte rund 100 statt 43 Sekunden.
- **Eigener Fehlalarm.** `project-ui` brach am Limit des Sammellaufs ab. Einzeln bestand der Test.

## Leistungswerte

| Messung | Wert | Stand |
|---|---|---|
| Suche nach Codex im Store | rund 0,4 s vor jedem Codex-Aufruf | 28.12. |
| Lasttest: 2.000 Notizen anlegen, suchen | 51 ms, 2 ms | [7736f94](https://github.com/umutlocke/NEXUS/commit/7736f94b2bbe138d664d9192a05ac393415a6bb1) · [[Git-Verlauf/7736f94b2bbe]] |
| Lasttest: 1.000 Karten, Leitstand, Graph | 17 ms, 3 ms, 20 ms | [7736f94](https://github.com/umutlocke/NEXUS/commit/7736f94b2bbe138d664d9192a05ac393415a6bb1) · [[Git-Verlauf/7736f94b2bbe]] |
| Fast-forward-Test vor und nach M06 | 3,2 s, 3,8 s | 29.12. |
| Vollständiger Vitest-Lauf | rund 43 s | 29.12. |

| Testumfang | Anzahl | Stand |
|---|---|---|
| Beginn von N01 | 237 in 32 Dateien | [7736f94](https://github.com/umutlocke/NEXUS/commit/7736f94b2bbe138d664d9192a05ac393415a6bb1) · [[Git-Verlauf/7736f94b2bbe]] |
| Nach S3 | 271 in 34 Dateien | [278a434](https://github.com/umutlocke/NEXUS/commit/278a434c8da790a696e6d9507316bae4be468d4c) · [[Git-Verlauf/278a434c8da7]] |
| Nach M03 | 313 in 40 Dateien | [b94a94f](https://github.com/umutlocke/NEXUS/commit/b94a94f7c1bf2f2dadc6a828ec06dce2b4dabeff) · [[Git-Verlauf/b94a94f7c1bf]] |
| Nach M04 | 323 in 42 Dateien | [72ec82b](https://github.com/umutlocke/NEXUS/commit/72ec82b91412e4dd7021ee6d25591fb25c0a61a1) · [[Git-Verlauf/72ec82b91412]] |
| Nach M05 | 339 in 44 Dateien | [973d799](https://github.com/umutlocke/NEXUS/commit/973d79916e3191744d2fe2309242de5b7526cc62) · [[Git-Verlauf/973d79916e31]] |
| Nach M06 | 358 in 46 Dateien | [30a831e](https://github.com/umutlocke/NEXUS/commit/30a831ec7e5c3ad2028deb1a14144244e197d3ac) · [[Git-Verlauf/30a831ec7e5c]] |
| Integration mit J07 | 376 in 46 Dateien | [0e35539](https://github.com/umutlocke/NEXUS/commit/0e355397470cdf1695f042819d1d692b3a234704) · [[Git-Verlauf/0e355397470c]] |
| Integration mit Obsidian | 381 in 49 Dateien | [60802b4](https://github.com/umutlocke/NEXUS/commit/60802b4b3dc077ee26f2d460a1b84bc289c3b89b) · [[Git-Verlauf/60802b4b3dc0]] |
| M07 auf eigenem Branch | 418 in 51 Dateien | [60ed0b6](https://github.com/umutlocke/NEXUS/commit/60ed0b66f959acb21efdf7cd1bbcdfbe11756b91) · [[Git-Verlauf/60ed0b66f959]] |

Der Zuwachs stammt von allen Beteiligten, nicht nur aus diesem Chat.

## Zweite Gesamtintegration · 30.12.

| Symptom | Ursache | Lösung |
|---|---|---|
| Private Chats konnten in einen Commit gelangen | Das Chatarchiv prüfte nicht, ob der Vault in einem Git-Ordner liegt | Sperre wie beim Vault-Export, mit Test |
| `board-ui` hängt beim Fortsetzen | M07 fragt nach einem abgebrochenen Online-Aufruf nach, der Test beantwortete den Dialog nicht | Der Test prüft die Warnung und antwortet |
| Entfernen eines Worktrees löscht ignorierte Dateien ohne Hinweis | Für Git gilt ein solcher Ordner als sauber | Die Vorschau nennt sie, neue Dateien verwerfen die Bestätigung |
| Worktree-Test scheitert nur unter Windows mit EPERM | Git versteckt die Datei `.git`, Windows verweigert dann das Überschreiben | Der Test löscht die Datei und legt sie neu an |
| Git-Tests überschreiten fünf Sekunden | Gleichzeitige Last- und Volltests anderer Agenten | Limit unverändert, Wiederholung bei ruhigem Rechner |
