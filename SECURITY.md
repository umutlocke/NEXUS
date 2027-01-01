# Sicherheitsgrenzen

## N03 bis N05 · Updates und Veröffentlichung

**Netzwerk und Browser:** NEXUS fragt nur nach einem Klick auf **Nach Updates suchen** die öffentlichen Releases von `umutlocke/NEXUS` bei GitHub ab, ohne Zugangsdaten. **Auf GitHub öffnen** startet den Browser mit einer von drei festen Adressen. Die Oberfläche kann keine eigene Adresse übergeben.

**Prüfung vor der Installation:** Der Kanal `update-app` nimmt nur Aktion und Kanal an. NEXUS verlangt genau einen passenden Dateinamen, höchstens 512 MiB, die SHA-256 von GitHub und eine gültige Signatur desselben Herausgebers wie das laufende Programm. Eine unsignierte NEXUS-Version installiert deshalb nie etwas selbst. Nach dem Schließen prüft ein Hilfsprogramm das gesperrte Paket erneut.

**Zustimmung und Sicherung:** Vor der Installation fragt NEXUS nach und sichert Datenbank, eigene Skills und Austauschbestand unverschlüsselt im Profil unter `backups`. NEXUS löscht diese Sicherungen nicht selbst. Laufende Arbeit, die Nachkontrolle beendeter Programme, Kopien und Terminals sperren Update und Neustart.

**Notstopp:** Er bleibt während Download, Rückfrage und Sicherung bedienbar, bricht das Update ab und entfernt das geladene Paket. Bis zum Aufheben ist auch die Suche nach Updates gesperrt.

**Release-Workflow:** Der Probelauf hat nur Leserechte und nutzt keine Schlüssel. Ein Entwurf verlangt `main`, die Variable `NEXUS_SIGNING_ENABLED` und eingerichtete Umgebungen. Nur der letzte Auftrag darf schreiben, und er veröffentlicht nichts.

**Offen vor der ersten Signierung:** `electron-builder` lädt das PowerShell-Modul `TrustedSigning` erst beim Signieren aus der PowerShell Gallery und legt nur eine Mindestversion fest. In diesem Schritt liegen die Azure-Zugangsdaten in der Umgebung. Vorher eine feste, geprüfte Modulversion installieren.

## K12a · Lokaler Werkzeugkatalog

Der Kern kennt zwei lesende Werkzeuge, `project.list` und `project.stats`. Er ist noch an keine Oberfläche und kein Modell angeschlossen.

- Jede Instanz gilt für genau ein Projekt und ein lokales Profil. Jedes Werkzeug ist einzeln freizugeben, Projektdateien schalten nichts frei.
- Die Rechte prüft NEXUS bei jedem Aufruf. Auch „nachfragen“ sperrt, bis es einen Bestätigungsdialog gibt.
- Ein laufender Dateizugriff lässt sich nicht unterbrechen. Ein verspätetes Ergebnis wird verworfen.

## L07a · Terminalverwaltung

Die Oberfläche übergibt nur den Namen einer erkannten Shell und die Kennung eines freigegebenen Projekts. Freie Pfade und Startargumente weist NEXUS ab. Den Ordner prüft NEXUS vor jedem Start erneut.

- Terminals gehören dir und laufen mit deinen Rechten. Ein Projektordner ist nur der Startordner und keine Grenze. Agenten haben keinen Zugriff darauf, und NEXUS schreibt nichts hinein.
- Der Notstopp beendet sie wie bisher nicht, nennt aber ihre Anzahl.
- **Grenze bei WSL:** Die Shell startet mit deiner normalen Linux-Konfiguration, zum Beispiel `.bashrc`. Die anderen Shells starten ohne eigene Konfiguration.

## J11d · Sicherung der Skills

Die Sicherung übernimmt Skill-Dateien nur aus fest vorgegebenen Ordnern und prüft Größe, Aufbau und Prüfsumme jeder Datei. Namen aus dem Manifest verwendet NEXUS nie direkt als Pfad.

- Junctions, symbolische und harte Links, fremde Dateien und beschädigte Skills brechen die Sicherung ab. Ein vorhandener Ordner wird nie überschrieben, ein halb geschriebener wird entfernt.
- Dateien des Betriebssystems wie `desktop.ini` und `.DS_Store` sowie unfertige Zwischendateien von NEXUS werden übergangen und nicht gesichert.
- Nach der Wiederherstellung bleiben abgeschaltete Skills abgeschaltet. NEXUS führt nichts aus und ändert keine Rechte.
- **Grenzen:** höchstens 100 Skills, 20 Fassungen je Skill und 32 MiB Zusatzdateien. Ein Skill mit erkanntem Zugangsschlüssel verhindert Sicherung und Upgrade, bis er bereinigt ist. Die Sicherung ist nicht verschlüsselt und nicht signiert.

## K10, K11 und J11 · Skills und Austausch

Skills sind geprüfte Textdaten. NEXUS führt sie nicht aus, sie ändern keine Rollen oder Rechte und lösen keine Werkzeuge aus.

- Eigene Skills liegen im Profilordner. NEXUS weist Verknüpfungen, Junctions, harte Links und Sonderdateien ab.
- Ein Skill ist auf 8.192 Byte und 4.000 Zeichen begrenzt, ein Paket auf 5 MiB und 500 Einträge. Unbekannte Felder und falsche Prüfsummen führen zur Ablehnung.
- Importierte Skills bleiben bis zur ausdrücklichen Aktivierung ausgeschaltet. Importierte Wissenseinträge sind privat, ohne Freigaben und Verweise.
- Export, Import und Sicherung brechen bei bekannten Formen von Zugangsschlüsseln ab. Andere Geheimnisse erkennt NEXUS nicht sicher.
- Während eines laufenden Auftrags sind Änderungen an Skills und die Übernahme von Paketen gesperrt.
- Vor jedem Aufruf vergleicht NEXUS Version und Prüfsumme des Skills mit der Freigabe.
- Ist der gespeicherte Skill-Zustand beschädigt, bietet NEXUS keine Skills an. Sonst könnten deaktivierte Skills wieder aktiv werden.

Die Installationskennung im Austauschbestand bleibt bei einer Wiederherstellung erhalten, auch auf einem zweiten Rechner. Sie zeigt nur die Herkunft an. Duplikate und Konflikte erkennt NEXUS am Inhalt.

**Projektgedächtnis:** Es liest nur Dateien, die bereits auf GitHub liegen, und schreibt nur in `Projektgedächtnis/` im Vault. Chats und private Notizen liest es nicht, bearbeitete Notizen überschreibt es nicht.

## L05b · Suche im Chat und Zitate

Die Suche liest nur Nachrichten des gewählten Chats, im geöffneten Thread nur dessen Nachrichten. NEXUS lehnt einen unbekannten Chat ab, bevor es liest. Der Worker öffnet die Datenbank nur lesend und liefert höchstens 1.000 Treffer. Suchtexte werden nicht gespeichert.

Ein Zitat erreicht ohne ausdrückliche Auswahl nur den Verfasser und die ursprünglichen Empfänger der zitierten Nachricht. Die Auswahl ersetzt keine Rechte:

- Wer das Zitat erhält, braucht **Kontext**. Stammt es von einem anderen Profil, prüft NEXUS **Kontext** und **Kontakt** bei Verfasser und Empfänger.
- In einer Übergabekette gelten beide Rechte für alle Beteiligten.
- Für ein zurückgehaltenes Zitat verlangt NEXUS diese Rechte nicht mehr, weil es nichts überträgt. Vorher waren sie bei jedem Zitat nötig. Die Änderung ist also nicht in jedem Punkt strenger.
- NEXUS speichert die Auswahl nicht. Nach einer Unterbrechung geht das Zitat nicht an zusätzliche Profile.

**Grenze:** In einer Übergabekette erhält das nächste Profil die vorige Antwort. Sie kann Inhalte eines Zitats wiedergeben, das diesem Profil nicht direkt übergeben wurde.

## Öffnen des Profils

NEXUS prüft vor jedem Öffnen, ob die Datenbank zu NEXUS gehört, ihre Schemanummer bekannt ist und ihre Seiten unbeschädigt sind. Schlägt die Prüfung fehl, startet NEXUS nicht. Es löscht, ersetzt oder repariert dabei nichts. Eine leere Datei neben früheren Sicherungen gilt als Schaden und nicht als neues Profil.

Bei einer Sperre versucht NEXUS es höchstens dreimal. Nach dem Wechsel auf diesen Stand das Profil nicht mehr mit Beta 7 oder älter öffnen. Diese Versionen prüfen die Schemanummer nicht und starten nicht oder zeigen nur einen Teil der Daten. Der sichere Rückweg ist die automatische Sicherung unter `backups`.

## L05a · Darstellung von Nachrichten

Nachrichten werden als Markdown gelesen und ausschließlich als React-Elemente ausgegeben. HTML aus Nachrichten erscheint als Text. Es gibt keine anklickbaren Verweise und keine Bildelemente, deshalb lädt und öffnet eine Nachricht nichts. Nur Adressen mit `http`, `https` und `mailto` werden hervorgehoben, in der Form, in der sie tatsächlich verwendet würden.

Codeblöcke machen unsichtbare Zeichen und Zeichen sichtbar, die die Leserichtung umkehren. Kopiert wird der unveränderte Originaltext, er kann solche Zeichen weiterhin enthalten. Kopieren geschieht nur nach Klick oder Tastendruck. Die Sperre der Zwischenablage-Berechtigung und die Inhaltsrichtlinie der Seite sind unverändert. Die Verschachtelung ist auf acht Ebenen begrenzt.

## M08 · Texte im Graph nachladen

Der Kanal `graph-texts` nimmt 1 bis 200 Kennungen mit höchstens 160 Zeichen an und liefert nur Texte, die der Graph selbst zeigt. Ausgeblendete Nachrichten, Notizinhalte und unbekannte Kennungen fehlen in der Antwort. Der Test `tests/graph-texts.test.ts` prüft das.

## Lokale Modelle · Kennungen und Zeitlimits

Kennungen mit Schrägstrich sind nur für Ollama und LM Studio zulässig und folgen einem festen Muster mit höchstens 100 Zeichen. NEXUS sendet sie nur als Datenfeld an die festen lokalen Adressen, nie als Teil einer Adresse oder eines Befehls. Cloud-Modelle, entfernte Modelle und Umleitungen bleiben gesperrt, auch für einzelne geladene Instanzen in LM Studio.

Ein lokaler Aufruf kann jetzt bis zu 30 Minuten statt drei Minuten laufen, solange Text ankommt. Kontrollzeichen ohne Text verlängern ihn nicht. Notstopp, Abbrechen und das Zeitlimit der Warteschlange beenden ihn weiterhin sofort. Die Grenzen lassen sich über Umgebungsvariablen nur innerhalb fester Höchstwerte ändern, keine Phase wird unbegrenzt.

## K08 und K09 · Modellwahl und Ausfallprofil

Die automatische Modellwahl kann keine Empfänger hinzufügen. Zulässig sind nur die auf der Karte freigegebenen Profile, der feste Verantwortliche und das Prüfprofil. Lokale Bindung, Rollenrechte und USD-Limit gelten unverändert, kostenpflichtige APIs bleiben im Board gesperrt.

Das Ausfallprofil muss ebenfalls freigegeben sein, ein anderes Modell haben und darf weder Prüfer noch Verantwortlicher sein. Der Freigabedialog nennt es mit Anbieter, Modell und möglichen Kosten. NEXUS wechselt nie unbeaufsichtigt:

- Ist das Arbeitsprofil schon vor dem Start nicht erreichbar, springt der Ersatz erst nach der Freigabe ein.
- Bricht ein begonnener Aufruf ab, pausiert die Karte. Der erste Versuch kann trotzdem etwas gekostet haben.
- Nach einem Notstopp, einem Absturz oder normalen Beenden während des Ersatzlaufs bleibt der Ersatz für den offenen Schritt vorgesehen und wird erneut abgefragt.

**Grenzen:** Ob ein Kontingent erschöpft war, leitet NEXUS aus der Fehlermeldung ab. Die Zeichenzahl ist nur ein Näherungswert für den Umfang. Preise stehen vorab nicht fest. NEXUS-Versionen vor K09 können Karten mit Ausfallprofil nicht lesen. Seit Schema 9 lehnen Zwischenstände ab Schema 1 ein solches Profil deshalb ganz ab.

## K06 und K07 · Weitere Anbieter und gemischte Reviews

**OpenRouter:** Nur die Adresse `https://openrouter.ai/api/v1` mit eigenem Schlüssel und einer Modell-ID im Format Anbieter/Modell. Die Freigabe bindet OpenRouter und das Modell. Welcher Anbieter den Auftrag ausführt, entscheidet OpenRouter und kann wechseln. Für vertrauliche Inhalte ist das nicht geeignet.

**Gemini API CLI:**

- Die Datei liegt unter `~/.nexus/bin` und wird vom Nutzer abgelegt. NEXUS lädt nichts herunter und startet nur Version 0.8.0 mit bekannter Prüfsumme, jeweils als Kopie in einem leeren Ordner.
- Der Prozess erhält den Auftrag über die Standardeingabe und den Schlüssel über seine Umgebung. Suchpfad, Google-Anmeldungen und Proxy-Angaben des Systems erreichen ihn nicht.
- NEXUS startet nur die Textausgabe ohne Werkzeuge. Antworten mit Werkzeugaufrufen oder mit dem Schlüssel im Text werden verworfen.
- Der Prozess gehört zu den verwalteten Prozessen und endet beim Notstopp. Eine Betriebssystem-Sandbox gibt es nicht. Stürzt NEXUS während eines Aufrufs ab, kann die Programmkopie im temporären Ordner zurückbleiben. Sie enthält keinen Schlüssel.

**Reviews:** Die gespeicherten Profile legen die Prüfseite fest, auch bei Folgefragen und nach einem Neustart. Kostenpflichtige APIs sind von Reviews ausgeschlossen. Rechte und Verfügbarkeit prüft NEXUS vor dem Start, beim Start aus der Warteschlange und noch einmal, bevor der Entwurf weitergeht. Nach einem Notstopp geht der Entwurf nicht weiter. Obsidian-Notizen bleiben auf lokale Direktaufträge beschränkt.

**Grenze:** NEXUS kennt das angemeldete Konto einer CLI nicht und kann einen Kontowechsel nicht erkennen. Vor der Übertragung früherer Inhalte bestätigt der Nutzer das Konto selbst.

## Grenze · Windows verweigert Prozessabfragen

Windows kann Abfragen nach laufenden Prozessen minutenlang abbrechen, wenn andere Programme denselben Dienst auslasten. Davon sind auch `taskkill` und die Suche nach übrig gebliebenen Prozessen betroffen.

Notstopp und Abbruch beenden dann zuerst das direkt gestartete Programm. Danach liest NEXUS die Prozessliste ohne diesen Dienst und beendet die nachweislich zugehörigen Unterprozesse einzeln. Gibt das System keine Auskunft, beendet NEXUS nichts auf Verdacht, meldet das und prüft erneut.

Nicht erfasst werden Unterprozesse, deren Zwischenprozess zwischen zwei Kontrollen gestartet und wieder beendet wurde. Windows hinterlässt dann keinen Nachweis der Herkunft. Die Kontrollen laufen zwei Sekunden nach dem Start und dann alle zehn Sekunden.

## Lokale Modelle · Fehlertexte

Fehlertexte lokaler Dienste werden nur ausgewertet, um eine passende Meldung zu wählen. Sie werden weder angezeigt noch gespeichert. Gelesen werden höchstens 5 MiB, bei einer Fehlerantwort höchstens eine Sekunde lang.

## K05 · Kompatible APIs

Der Kanal `compatible-session` nimmt nur Basisadresse, Modell und die Schlüsseloption an und ist während des Notstopps gesperrt. Erlaubt sind `127.0.0.1` mit Port und ohne Schlüssel oder eine externe Domain über HTTPS mit Zertifikatsprüfung. Adressen mit Zugangsdaten, Parametern oder abweichender Schreibweise weist NEXUS ab.

Vor der Freigabe zeigt der Hauptprozess den vollständigen Zielpfad und das Modell. Ein optionaler Schlüssel kommt aus der Zwischenablage, gilt nur für dieses Ziel und bleibt bis zum Trennen im Arbeitsspeicher des Hauptprozesses. NEXUS speichert ihn nicht. Die Schlüssel aus K03 und K04 verwendet dieser Weg nie.

Die Kennung eines Profils entsteht aus Ziel und Modell. Wartende Aufträge und Folgefragen gehen deshalb nie an ein anderes Ziel, sondern scheitern vor dem Senden. Weiterleitungen und Wiederholungen gibt es nicht.

Auch ein Dienst auf dem eigenen Rechner kann Inhalte weiterleiten. Er zählt deshalb als online, braucht Online- und Kostenrecht und erhält keine Obsidian-Notizen. Chat, Board und Dateivorschläge bleiben gesperrt.

Nicht geprüft: echte externe Dienste und Zertifikatsketten.

## L11 · Benachrichtigungen, Suche und letzter Stand

Der Kanal `notify` nimmt nur `done`, `failed`, `decision` und `test` an. Den Text bestimmt der Hauptprozess, jeder Anlass erscheint höchstens einmal in fünf Sekunden. Titel und Inhalte gelangen nicht in die Mitteilungszentrale. Die Sperre für Berechtigungsanfragen der Seite bleibt unverändert.

Die Suche verwendet die vorhandenen Kanäle und zeigt nur freigegebene Projekte, aktive Profile und nicht archiviertes Wissen. Übliche Namen von Zugangsdateien wie `.env` und `*.pem` erscheinen nicht als Treffer.

Der angefangene Auftragstext liegt unverschlüsselt im lokalen App-Profil, wie bisher schon Chatentwürfe. Das Abschalten der Wiederherstellung löscht ihn.

## J10 · Projektmanifest

`nexus.project.json` gilt als unzuverlässige Eingabe. Erlaubt sind nur Format, Version, Kennung, Name und relative Pfade. Unbekannte Felder, neuere Versionen, `..`, absolute Pfade, sensible Namen und Steuerzeichen weist NEXUS ab. Die Datei darf höchstens 64 KiB groß sein, Verknüpfungen und Mehrfachverlinkungen sind gesperrt.

Der Export liest keine Dateiinhalte. Verborgene und sensible Namen lässt er aus, von `.gitignore` erfasste Namen dagegen nicht. Die Vorschau zeigt deshalb die vollständige Datei. Schreiben verlangt die Schreibfreigabe des Projekts und wartet auf laufende Git-Aktionen.

Der Import ändert keine Projektdateien. Er übernimmt nach Bestätigung nur die Kennung ins lokale Profil. Doppelte Kennungen weist er ab, auch bei anderer Groß- und Kleinschreibung.

## K04 · Anthropic API

Für `anthropic-session` gelten dieselben Regeln wie für `openai-session` in K03: hinterlegter Schlüssel, Bestätigung im Hauptprozess, gültig bis zum Beenden, Notstopp oder Schlüsselwechsel. Beide Freigaben sind unabhängig voneinander.

Aufträge gehen ausschließlich per HTTPS an die feste Adresse der Messages-Schnittstelle, ohne Weiterleitungen, ohne Werkzeuge und ohne automatische Wiederholung. Nur eine Antwort mit regulärem Ende zählt als Erfolg. `paidApi` sperrt beide APIs in Chat, Board, Prüfungen und Dateivorschlägen. Verliert ein wartender Auftrag das Kostenrecht oder die Freigabe, startet er nicht.

Nicht geprüft: echte Aufrufe, Kontoberechtigung und Preise.

## J09 · Worktrees

NEXUS legt Worktrees nur im Nachbarordner `<Projektordner>-nexus-worktrees` an. `core/git.ts` öffnet weiterhin keine fremden Worktrees. Eigene laufen über `core/worktree-git.ts`, und nur mit einer gespeicherten Verknüpfung, die vor jeder Aktion in beide Richtungen geprüft wird. Bei jeder Abweichung sperrt NEXUS den Worktree und löscht nichts.

Hooks, Filterprogramme und Netzwerkprotokolle sind bei diesen Aufrufen abgeschaltet. Anlegen, Übernehmen und Entfernen brauchen Schreibfreigabe für das Projekt, sind während des Notstopps gesperrt und warten auf andere Git-Aktionen desselben Projekts. Übernahme und Entfernen sind an die gezeigte Vorschau gebunden und verfallen bei jeder Änderung.

Git betrachtet einen Ordner mit ignorierten Dateien als sauber und löscht sie beim Entfernen mit. Die Vorschau nennt sie deshalb. Branches bleiben erhalten. Fremde Worktrees werden weder angezeigt noch gelöscht.

## L01 · Einrichtung

Der Kanal `onboarding` speichert den Entwurf der Einrichtung und legt nach Bestätigung Abteilungen, Positionen, Profile und Projekte an. Projektpfade stammen ausschließlich aus dem nativen Auswahldialog und durchlaufen dieselbe Prüfung wie unter „Projekte“. Ordner werden nur zum Lesen geöffnet. Neue Positionen beginnen mit den vorsichtigen Standardrechten. Kostenpflichtige Modelle lassen sich über diesen Kanal nicht erlauben.

## M07 · Warteschlange

Die Warteschlange speichert keine Anfragen, Antworten oder Notizen. Nach Neustart, Absturz oder Notstopp startet kein Auftrag von selbst. `queue-action` und `resume-job` prüfen ihre Eingaben. `resume-job` ist während des Notstopps gesperrt, `queue-action` startet dann nichts. Vor dem Start eines wartenden Auftrags prüft NEXUS Rechte, Profile und Verbindung erneut. Ein fortgesetzter Auftrag braucht eine neue Prüfung. War ein Aufruf beim Abbruch offen, warnt die Rückfrage vor doppeltem Verbrauch. Der Text einer Obsidian-Notiz bleibt im Arbeitsspeicher. Solche Aufträge gelten nach einer Unterbrechung als abgebrochen.

Der Notstopp beendet laufende Aufträge und pausiert alle wartenden. Das Aufheben startet nichts. Wird die OpenAI API abgeschaltet oder das Recht für kostenpflichtige Modelle entzogen, während ein API-Auftrag wartet, startet er nicht.

## Privates Chatarchiv

`chat-archive.mjs` liest Sitzungsdateien von Codex und Claude Code unter dem eigenen Benutzerkonto und schreibt nur in den lokalen Vault. Es überträgt nichts, meldet sich nirgends an und gehört nicht zur App. Um NEXUS-Sitzungen zu erkennen, öffnet es auch die Dateien anderer Claude-Projekte und sucht dort nach dem Titel. Übernommen werden daraus nur Sitzungen mit NEXUS im Titel.

Übernommen wird sichtbarer Text. Denkschritte, Werkzeugausgaben und Systemereignisse entfallen. Bekannte Schlüsselformate werden ersetzt, das erkennt nicht jedes Geheimnis. Geänderte Dateien im Archiv werden nicht überschrieben. Liegt der Vault in einem Git-Ordner, bricht das Archiv ab, damit private Chats nicht in einen Commit gelangen.

Das Archiv bleibt bestehen, wenn die ursprüngliche Sitzung gelöscht wird. Kein Modell erhält Zugriff darauf.

## K03 · OpenAI API

Der Kanal `openai-session` nimmt nur einen Wahrheitswert an und ist während des Notstopps gesperrt. Das Einschalten verlangt einen hinterlegten Schlüssel und eine Bestätigung im Hauptprozess. Es gilt bis zum Beenden, bis zum Notstopp oder bis der Schlüssel geändert oder entfernt wird.

Aufträge gehen ausschließlich per HTTPS an die feste Adresse der Responses-Schnittstelle, ohne Weiterleitungen und mit `store: false`. Der Schlüssel verlässt den Hauptprozess nicht. Antworten sind in Zeit und Größe begrenzt. Nur ein vollständiges Abschlussereignis zählt als Erfolg. Fehlertexte des Anbieters erscheinen nicht, eine automatische Wiederholung gibt es nicht.

Ein Direktauftrag braucht ein Profil mit API-Modell sowie die Rechte `online` und `paidModels`. Chat, Board, Prüfungen und Dateivorschläge weisen die API im Hauptprozess ab. Obsidian-Notizen und Folgefragen darauf bleiben lokalen Modellen vorbehalten. Kosten meldet die Schnittstelle nicht, deshalb sperrt ein USD-Limit den Start.

Nicht geprüft: echte Aufrufe, Kontoberechtigung und Preise.

## Vault-Abgleich

Die Windows-Aufgabe nutzt eine geprüfte lokale Skriptkopie ohne automatische Codeupdates. Alle GitHub-Branches des Projekts werden mit vorhandener Git-Anmeldung gelesen. Kein Checkout oder Push. Der Zwischenspeicher enthält die Git-Historie. Vault und Cache vertraulich behandeln. Markdown aus fremden Branches als ungeprüft behandeln, keine externen Inhalte oder ausführenden Plugins automatisch zulassen.

## Obsidian · Lokale Projektnotizen

Die Startanfrage kann einen Markdown-Ausschnitt bis 24.000 Zeichen enthalten. Der Hauptprozess prüft unabhängig von der Oberfläche:

- Empfänger ist Ollama oder LM Studio. Online-Anbieter und Prüfmodus werden abgelehnt. Ollama-Modelle, die in der Cloud laufen, bietet NEXUS nicht an.
- Neuer Direktauftrag ohne Folgefrage und ohne weiteres Wissen.
- Das Recht für Kontext gilt. Bei Rückfrage nennt der Dialog die Obsidian-Notiz.
- Bekannte Schlüsselformate, umkehrende und versteckte Steuerzeichen führen zur Ablehnung.

NEXUS öffnet keine Pfade aus der Oberfläche und folgt keinen Links. Die Notiz selbst wird nicht gespeichert. Die Antwort wird gespeichert und kann Inhalte wiedergeben. Eine Folgefrage bleibt beim selben Anbieter. Wer die Antwort selbst in einen anderen Chat kopiert, gibt sie dort weiter. Der lokale Dienst muss vertrauenswürdig sein.

`scripts-vault.mjs` schreibt nur Git-Metadaten und versionierte Dokumente in den Vault, überschreibt nichts und lehnt Ziele innerhalb eines Git-Ordners ab.

K13a · usage-rate speichert ausschließlich drei geprüfte Auswahlwerte je beendetem Aufruf im lokalen Profil. Die vorhandene Verbrauchsabfrage liefert die Bewertungen und aggregierte Gruppen. Schema 2 ergänzt call_ratings. Vor einem Upgrade sichert M03b das bisherige Profil. Keine Freitexte, externe Übertragung oder automatische Umleitung.

K06a · gemini-version liest auf ausdrücklichen Klick nur npm-Paketmetadaten und liefert eine geprüfte Versionszeichenfolge oder einen leeren Wert. Kein Start, Login, Schlüsselzugriff oder Modellauftrag. Die Angabe bestätigt keine Echtheit. [Gemini Headless](https://geminicli.com/docs/cli/headless/) bietet strukturierte Antworten und Werkzeugereignisse. Vor einer Aktivierung bleiben Kontotyp, Werkzeugabschaltung und Kontextisolation zu prüfen. [OpenRouter](https://openrouter.ai/docs/api_reference/overview) kommt als optionaler Endpunkt nach M04/K05 mit ausdrücklicher Empfängerfreigabe infrage.

## M06 · Manipulierte Inhalte

Nachrichten, Modellantworten, Dateien, Importe, Teamdaten und Ausgaben von Werkzeugen sind Daten. Die Oberfläche zeigt sie als Text ohne HTML und ohne Links. Eine Freigabe entsteht nur durch eine Eingabe im Fenster oder im nativen Dialog, nie durch den Inhalt einer Antwort.

**Fremde Projektordner.** Eine Git-Konfiguration im Projekt kann Programme nennen. NEXUS liest sie vor jeder Aktion, was selbst nichts startet, und schaltet Filter beim Lesen ab. Enthält sie Filter, Verbindungsprogramme, Proxy- oder Zertifikatseinstellungen, fremde Anmeldehelfer oder bedingte Einbindungen, sperrt NEXUS die betroffenen Aktionen. Die persönliche Git-Konfiguration des Benutzers gilt weiterhin für Anmeldung und Verbindung. Im eigenen Terminal gelten diese Sperren nicht.

**Namen und Importe.** Namen von Profilen und Positionen dürfen keine Steuerzeichen oder unsichtbaren Zeichen enthalten, die Schreibrichtung ändern oder Text verstecken. Importierte Notizen und Profile sowie Dateivorschläge mit versteckten Richtungs- oder Tag-Zeichen werden abgewiesen. Ähnlich aussehende Buchstaben aus anderen Schriften erkennt NEXUS nicht.

**Restrisiken.** Ein Modell kann eingebetteten Anweisungen inhaltlich folgen und zum Beispiel ein falsches Review liefern. Beim vorab geplanten Modellwechsel kann das auch die Abstimmung beeinflussen. Sie erreicht dann nur das vom Benutzer bereits freigegebene Profil. Ergebnisse vor der Übernahme prüfen. Eine manipulierte Sicherung kann weiterhin falsche Inhalte und Rechte enthalten, daher nur eigene Sicherungen zurückspielen. Ändert ein anderes Programm die Git-Konfiguration oder Verknüpfungen während einer laufenden Aktion, greift die Prüfung nicht.

## M05 · Notstopp

Der Hauptprozess setzt die Sperre durch, nicht die Oberfläche. Betroffen sind alle IPC-Kanäle, die Programme, Modellaufrufe oder Git-Änderungen starten, und zusätzlich der Prozessstart selbst. Die Kanäle `halt`, `halt-release`, `processes-inspect` und `processes-end` nehmen keine Parameter an. Die Oberfläche kann also keine Prozess-ID vorgeben. Aufheben und nachträgliches Beenden verlangen eine Bestätigung im nativen Dialog. Der Notstopp selbst fragt nicht nach und beendet auch zweifelsfrei erkannte Prozesse einer früheren Sitzung.

Bereits an einen Anbieter gesendete Anfragen kann NEXUS nicht zurückholen. Sie können dort weiter Kontingent verbrauchen. Der Abgleich mit einem verbundenen Teamserver läuft weiter, startet aber keine Aufträge.

## M04 · Aufbewahrung und Löschung

NEXUS bewahrt Verläufe unbegrenzt auf und löscht nur auf ausdrückliche Bestätigung im nativen Dialog. Danach überschreibt SQLite die freien Bereiche und baut die Datei neu auf. Frühere Dateiblöcke auf dem Datenträger, Schattenkopien, Cloud-Kopien und eigene Sicherungen erreicht NEXUS nicht. Nach dem Löschen einzelner Notizen können kurze Reste bis zum nächsten Neuaufbau in der Datei bleiben.

Die Datenbank und ihre Sicherungen sind nicht verschlüsselt. BitLocker oder FileVault aktivieren. NEXUS schreibt keine eigenen Protokolldateien. Fehlerausgaben der CLI werden festen Texten zugeordnet und nicht gespeichert.

## M04 · API-Schlüssel

Die Oberfläche nennt nur den Anbieter. Der Hauptprozess liest den Schlüssel aus der Zwischenablage, prüft das Format, zeigt im nativen Dialog die letzten vier Zeichen und leert danach die Zwischenablage. Der Renderer erhält weder den Schlüssel noch Teile davon oder die Kennung der Datei. Windows schützt den Inhalt über DPAPI, macOS über den Schlüsselbund. Unter Linux lehnt NEXUS den unverschlüsselten Ersatzspeicher ab.

Anbieter und Kennung sind Teil des verschlüsselten Inhalts, vertauschte Dateien weist NEXUS ab. Profilsicherungen enthalten nur die Referenz. Nach einer Wiederherstellung ist der Schlüssel neu zu hinterlegen. Fehler aus IPC-Aufrufen werden vor Anzeige und Konsole um bekannte Schlüsselformate bereinigt.

Restrisiken: Programme unter demselben Benutzerkonto können DPAPI-Daten entschlüsseln. Der Windows-Zwischenablageverlauf oder dessen Cloud-Abgleich kann eine Kopie behalten. Die Exportprüfung erkennt gängige Formate (OpenAI, Anthropic, GitHub, AWS, Google, Slack, PEM), keine beliebigen Passwörter. Sie prüft weder Aufträge an Modelle noch Git-Commits oder Profilsicherungen.

## M03 · Profilsicherungen

Eine Sicherung enthält alle lokalen Aufträge, Chats, Aufgaben, Notizen, Rechte und Projektpfade unverschlüsselt. Sie ist so vertraulich wie das Profil selbst und gehört weder in ein Repository noch in einen geteilten Ordner. Projektdateien und Anmeldedaten der CLI sind nicht enthalten. Verschlüsselung und Aufbewahrung folgen mit M04. Der IPC-Kanal `profile-backup` nimmt nur die drei Aktionen Sichern, Prüfen und Wiederherstellen an, nie einen Pfad.

Die Prüfsumme erkennt Übertragungs- und Speicherfehler. Sie beweist keine Herkunft, denn wer die Datenbank ändert, kann auch das Manifest ändern. Nur eigene Sicherungen zurückspielen. Eine wiederhergestellte Kopie bringt ihre damaligen Rechte mit. Die Sitzungsfreigabe zum Bearbeiten eines Projekts wird nicht gespeichert.

## K02b · Grenzen und Auswertung

usage-overview und usage-save nutzen die geschützte Desktopbrücke mit strikter Eingabeprüfung. Die Übersicht liefert Summen und maximal 50 Versuche ohne Nutztexte oder interne Auftrags-IDs. Regeln werden nur für vorhandene Projekt-IDs und definierte Bereiche angenommen. Während eines Modellauftrags sind Änderungen gesperrt. Die Grenzen gelten für das lokale Profil. Externe Terminals und persönliche Anbieter-Sitzungen liegen außerhalb der Erfassung.

## K02a · Lokale Verbrauchsdaten

Das Desktopprofil speichert für Adapterversuche IDs, Quelle, Anbieter, angeforderte Modellkennung, Start, Dauer, Status und gemeldete Token und USD. Das Protokoll enthält weder Auftragstexte noch Antworten, Dateipfade oder Fehlertexte. Lokale Modellkennungen können vertraulich sein. Die Daten bleiben im Profil und werden nicht an den Teamserver übertragen.

## K01 · Prüfstatus

Der vorhandene Anbieterstatus enthält zusätzlich die erkannten Denkstufen und die Unterstützung manueller Modellkennungen. Rohe CLI-Hilfe, Kontodetails und Schlüssel werden dafür nicht an die Oberfläche übertragen. Die Anzeige ersetzt keine Berechtigungsprüfung. Beim Start verifiziert der Adapter die Verbindung und benötigte Optionen erneut.

## Speicherarme Aufgabenansicht

Die schreibgeschützten Aufrufe `task-cards` und `read-task` durchlaufen dieselbe Absender- und Frameprüfung wie `tasks`. Die Liste nimmt keine Parameter an und enthält nur ID, Version, Titel, Beschreibung, Zustand, Priorität, Zuständigkeit, Fälligkeit und Fortschritt. Der Einzelabruf verlangt eine UUID. Rechte, Schreibwege und Versionsprüfung bleiben unverändert. Der vollständige Abruf bleibt für bestehende Aufrufer verfügbar.

Im [Linux-Paket](deploy/team/README.md) bleibt der Teamdienst auf Loopback. Caddy übernimmt HTTPS nach gesondertem Start. Das Anfragelimit von 120 je festem Minutenfenster verwendet die vom lokalen Proxy übermittelte IP-Adresse. Nur den vorgesehenen Proxy und keine ungeprüften weitergereichten Header verwenden. Die automatische Sicherung liegt zunächst auf demselben Server. Vor dem produktiven Einsatz getrennt sichern und den Wiederanlauf prüfen.

Der lokale Teamserver meldet unter `GET /healthz` nur den Betriebsstatus. Die Administrationsbefehle für Sicherung und Schlüsselwechsel laufen direkt auf dem Host. Sicherungen enthalten Teamtexte und Mitgliedernamen. Sie müssen wie die Live-Daten geschützt werden. Bei Wiederherstellung entstehen neue Schlüssel. [Betriebsanleitung](docs/entwicklung/TEAMBEREICH.md).

## N01 · Aufträge ohne Profil bestätigen

Ohne Profil gibt es keine Position mit gespeicherten Rechten. Der Hauptprozess behandelt Online-Aufruf, Review und frühere Nachrichten dann immer als „Vorher fragen“. Das gilt auch für Folgefragen zu älteren Aufträgen und für den Anbieter ohne Profil in einem gemischten Review. Eine dauerhafte Freigabe ist nur über ein Profil möglich.

## N01 · Lesezugriff von Codex sperren

NEXUS schaltet bei jedem Codex-Aufruf `shell_tool`, `unified_exec` und `view_image` ab. Dazu kommen, sofern vorhanden, Apps, Plugins, Hooks, Browser- und Computersteuerung, Bilderzeugung, Erinnerungen und nachladbare Werkzeuge. Die Namen gleicht der Hauptprozess vorher mit `codex features list` ab. Fehlt eine der drei Dateisperren, startet kein Auftrag. `--sandbox read-only` bleibt als zweite Schranke bestehen.

Restrisiken: `apply_patch` ist in Codex fest eingebaut. Schreiben verhinderte die Sandbox in der Probe, die Fehlermeldung verrät aber, ob eine geratene Zeile in einer Datei vorkommt. Codex übernimmt außerdem die persönliche Datei `AGENTS.md` aus seinem Benutzerordner in den Auftrag. Neue Codex-Versionen können weitere Werkzeuge mitbringen. Nach einem Update `npm run test:codex-tools` ausführen. Der Test nutzt einen lokalen Ersatz für das Modell, ein leeres Codex-Profil und kein Kontingent.

## N01 · Delegationsrecht durchsetzen

Als Delegation gilt, wenn die Ausgabe eines Agenten ohne weitere Benutzereingabe den Aufruf eines anderen Profils auslöst. Das betrifft die automatische Übergabe im Chat und den Modellwechsel auf dem Board. Die Verteilung unabhängiger Board-Schritte löst der Benutzer mit dem Start des Plans aus. Sie ist keine Delegation, und die Profile erhalten dabei keine fremden Beiträge. Die Weitergabe an ein Prüfprofil regeln die Rechte für Kontakt, Kontext und Review.

Acht der 15 Rechte haben noch keine Agentenfunktion und keine Prüfstelle: Dateien anlegen und löschen, Terminal, Programme starten, Git, Abhängigkeiten installieren, Wissen bearbeiten und kostenpflichtige Modelle. Kontingentaufrufe steuert das Recht für Online-Modelle. Die Liste steht in shared/api.ts, ein Test vergleicht sie mit den Prüfstellen. Abweichende Projektregeln gelten nur für Dateivorschläge, da Chats, Aufgaben und Direktaufträge keinem Projekt zugeordnet sind.

## N01 · CLI-Version prüfen und Fehlerursachen anzeigen

NEXUS ordnet Fehlerausgaben der CLI im Hauptprozess festen Texten zu. Der Originaltext wird weder angezeigt noch gespeichert, da er Pfade, Kontodaten oder Auftragsinhalte enthalten kann. Fehlt eine benötigte Option, darunter `--sandbox` oder `--tools`, startet kein Auftrag.

## N01 · Codex aus dem Microsoft Store finden

Fehlen `NEXUS_CODEX` und ein Treffer im Suchpfad, fragt der Hauptprozess unter Windows den Ordner der Codex-App ab. Er startet dafür die Windows PowerShell über ihren festen Systempfad mit einer unveränderlichen Abfrage, ohne Profil und mit höchstens sechs Sekunden Laufzeit. Akzeptiert werden nur lokale Ordner mit dem Paketnamen und der Herausgeberkennung von OpenAI.Codex. Eingaben aus der Oberfläche fließen nicht ein. Die Signatur der Programmdatei prüft NEXUS nicht selbst.

## Teamserver

Der Befehl `post` enthält nur eine Nachrichten-ID und den Text. Der Server ergänzt den Absender aus der authentisierten Sitzung. Die letzten 100 Nachrichten sind für alle Mitglieder sichtbar. Fremde Rollenhinweise als unvertrauenswürdige Texte prüfen. Die Übernahme als Profilentwurf führt keine Anweisungen aus und setzt keine Position.

`team-connect` prüft Adresse und Schlüssel und zeigt den Zielserver in einem nativen Bestätigungsdialog. Der Hauptprozess behält den Zugang nur für die Sitzung. `team-exchange` akzeptiert ausschließlich die Befehle Lesen, Schreiben und Entfernen mit validierten Daten. `team-disconnect` beendet die Sitzung. Keine Weiterleitungen. HTTPS ist für externe Ziele Pflicht. HTTP ist für den lokalen Test auf 127.0.0.1 erlaubt.

Die Rollenprüfung und die Versionsprüfung erfolgen auf dem Server. Die Konfigurationsdatei enthält Hashwerte zufälliger Schlüssel. Schlüsseldateien aus der Einrichtung getrennt verwahren. Auf dem Server gibt es keine Ende-zu-Ende-Verschlüsselung und keine Trennung der Sichtbarkeit einzelner Teamdokumente. Beim Speichern werden alle Mitglieder Empfänger. Der Dienst liest die privaten SQLite-Profile nicht. Weitere Betriebsgrenzen in der [Anleitung](docs/entwicklung/TEAMBEREICH.md).

## Lokale Markierungen

Der IPC-Kanal `bookmark` akzeptiert Ergebnistyp, UUID und einen booleschen Zustand. SQLite speichert ausschließlich Referenzen. Der Filter greift vor dem Blättern. Chatmarkierungen und einzelne Reaktionen liegen im lokalen Browserprofil. Sie sind keine Lesebestätigung für andere Personen.

## Lokale Ergebnisse

Die Ergebnisansicht zeigt dem Benutzer des geöffneten Profils auch private aktive Wissenseinträge. Wer den Bildschirm teilt, sollte die Vorschau vorher schließen. Die Suche erteilt Agenten keine Leserechte und sendet keine Inhalte an Modelle. Die Projektzuordnung gewährt keinen Dateizugriff.

Der Hauptprozess prüft die IPC-Eingaben für `search-results`, `assign-project`, `task-cards` und `read-task`. Die Suche erhält den festen SQLite-Pfad des Profils und arbeitet in einem Worker mit Lesezugriff. Zuordnungen prüft und schreibt der Hauptprozess. Die Ergebnisse enthalten Text, der wie andere lokale Inhalte unvertrauenswürdig sein kann.

## Beta J06 · Fetch und Pull

git-sync (nur Projekt-ID) liest Branch, Upstream, Remote-Name, Remote-Adresse und Abweichung ohne Netzwerk. Upstreams kommen aus for-each-ref, Remotes aus git remote und remote get-url. Die Adresse wird mit denselben Regeln wie beim Klonen geprüft (HTTPS ohne Benutzerangaben, SSH oder absolute lokale Pfade; keine Zugangsdaten, Abfrage- oder Anhangdaten). Ungültige oder Zugangsdaten enthaltende Adressen werden nicht zurückgegeben; die Oberfläche zeigt nur eine allgemeine Meldung.

git-fetch und git-pull akzeptieren nur die Projekt-ID, verlangen Projects.requireWrite (Sitzungsfreigabe „Bearbeiten erlauben“) und sind während eines Klons oder aktiven Agentenauftrags gesperrt; Schreibbefehle je Repository sind serialisiert. Für die Systemanmeldung laden Netzbefehle die globale und System-Konfiguration (Credential Helper, SSH-Agent), GIT_TERMINAL_PROMPT=0 verhindert Terminalabfragen. Die Protokolle bleiben auf https, ssh und file beschränkt (protocol.allow=never plus gezielte Freigaben), Submodule, Tags, Wartung und Aufräumen sind aus (--no-tags, --no-recurse-submodules, --no-prune, submodule.recurse=false, gc.auto=0, maintenance.auto=false). Mit Upstream wird nur der konfigurierte Upstream-Branch per explizitem RefSpec abgerufen, ohne Upstream die konfigurierten Fetch-Refspecs des Remotes. Netzbefehle laufen ohne Shell mit fester Argumentliste und höchstens 120 Sekunden; Fehlermeldungen nennen keine Zugangsdaten oder Konfigurationsdetails.

git-pull führt zuerst fetch aus und prüft dann Branch, HEAD, sauberen Index und Arbeitsbaum erneut. Nur bei ahead=0 und behind>0 und ohne ungelöste Konflikte folgt merge --ff-only --no-edit --no-verify --no-autostash --no-overwrite-ignore gegen die geprüfte Commit-ID des Remote-Branches; Hooks, Signaturprogramme, autoStash und Wartung sind aus. Divergenz, ungesicherte Änderungen, ignorierte Dateikollisionen, losgelöster Stand und fehlender Upstream brechen vor jeder Änderung mit klarer Meldung ab. Es gibt keine automatische Zusammenführung, kein Rebase und keine Ablage. Nach erfolgreichem Fast-forward werden Vorschau-Referenzen verworfen und Editor-, Diff- und Commit-Zustand zurückgesetzt.

## Integration · Push mit den Grenzen aus M06

Vor Push-Vorschau und Push prüft NEXUS die Konfiguration des Projekts wie beim Abrufen. `receivepack` gehört zu den gesperrten Einträgen. Angezeigt, gebunden und nach dem Push kontrolliert wird die Adresse, die Git tatsächlich zum Senden verwendet (`git remote get-url --push`). Bei mehreren Push-Zielen bricht die Vorschau ab. Steuernde Zeichen in Commit-Nachrichten erscheinen als Ersatzzeichen.

## Beta J07 · Push

git-push-preview (nur Projekt-ID) erstellt im Hauptprozess ohne Netzwerkzugriff eine einmalige Referenz und liefert Ziel-Remote, geprüfte Adresse, Branch, Ziel-Branch, Upstream-Hinweis, Abweichung und bis zu 50 ausgehende Commits (Commit-ID und Kurztext) mit Gesamtzahl. Ohne Upstream ist der gleichnamige Branch des gewählten Remotes das Ziel; er wird beim Push als Upstream eingerichtet. Ungültige oder Zugangsdaten enthaltende Adressen werden nicht ausgegeben, sondern als allgemeine Meldung gemeldet. Die Referenz bindet Projekt-ID, Projektstamm, Branch, HEAD-Commit, Remote, Adresse, Ziel-Branch, RefSpec, Remote-Tracking-Commit und Anzahl ausgehender Commits. Losgelöster Stand, ungelöste Konflikte, fehlender Commit, fehlender Remote und ungültige Adresse werden vor der Vorschau abgewiesen.

git-push akzeptiert ein striktes Objekt aus Projekt-ID und UUID-Referenz, verlangt Projects.requireWrite (Sitzungsfreigabe „Bearbeiten erlauben“) und ist während eines Klons oder aktiven Agentenauftrags gesperrt; Schreibbefehle je Repository sind serialisiert. Vor dem Aufruf prüft der Hauptprozess die Bestätigung gegen frischen Status, Remote-Konfiguration und Remote-Tracking-Commit und verwirft sie bei jeder Abweichung; eine Referenz ist einmal verwendbar. Der Push nutzt die Systemanmeldung (globale und System-Konfiguration, GIT_TERMINAL_PROMPT=0), beschränkt die Protokolle auf https, ssh und file und läuft ohne Shell mit fester Argumentliste und höchstens 120 Sekunden. Hooks sind über core.hooksPath auf dem Nullgerät und --no-verify aus, Submodule über --recurse-submodules=no und submodule.recurse=false, Tags über push.followTags=false, Signaturprogramme über push.gpgSign=false, Wartung und Aufräumen über gc.auto=0 und maintenance.auto=false. Der RefSpec refs/heads/<branch>:refs/heads/<ziel> hat kein führendes +; --force und --force-with-lease werden nie verwendet. Neuere Commits im Remote oder eine Remote-Ablehnung brechen mit klarer Meldung ab; lokaler Commit, Branch, Index, Arbeitsbaum und Entwürfe bleiben erhalten. Nach Erfolg liest git ls-remote --refs die Remote-Commit-ID und vergleicht sie mit dem gepushten Commit; erst bei Gleichheit meldet NEXUS Erfolg. Fehlermeldungen nennen keine Zugangsdaten oder Konfigurationsdetails. Die Oberfläche sperrt Push prüfen und Push ausführen ohne Sitzungsfreigabe und zeigt bei vorauslaufendem Remote eine Warnung mit gesperrter Bestätigung; erst Push ausführen sendet die bestätigten Commits. Grenzen: serverseitige Schutzregeln und Hooks des Remotes gelten unverändert; kein erzwungener Push, keine Konfliktlösung, keine Remote-Branchliste, kein Prune und keine Tags.

## Gegenprüfung J05 · R5 · Freigabegrenzen und Klonziel

Projects.requireWrite prüft die Sitzungsfreigabe im Hauptprozess vor git-stage, git-commit, git-create-branch und git-switch-branch sowie vor Editor-Schreibzugriffen. Ohne Freigabe werden diese Aufrufe als schreibgeschützt abgewiesen; die UI sperrt die Schaltflächen und benennt, dass die Freigabe Editor und Git-Schreiben umfasst. Agentenrechte sind davon getrennt; Agenten liefern weiterhin nur Vorschläge. Beim Klonen bindet die native Auswahl den Zielordner an Pfad und Verzeichnisidentität. clone-repo akzeptiert nur den ausgewählten Pfad; Clones.run prüft Identität und Leerstand unmittelbar vor dem Start erneut und bricht bei einem ausgewechselten oder belegten Ziel ohne Git-Aufruf ab.

## Gegenprüfung J05 · R4 · Sensible Namen

sensitiveName und sensitivePath melden .env, .env.production und weitere .env-Varianten, .npmrc, weitere Konfigurations- und Schlüsselnamen sowie private Schlüsseldateien in allen Pfadabschnitten. Bei Umbenennungen werden alter und neuer Pfad geprüft; die Oberfläche warnt vor dem Vormerken und in der Commit-Bestätigung. Meldungen, Vorschauen und Fehlermeldungen enthalten nur Pfadnamen, keine Dateiinhalte. Namensfilter ersetzen keinen vollständigen Geheimnisschutz.

## Gegenprüfung J05 · R3 · Abweichende Git-Konfiguration

git clone erhält nur für den Checkout die Kommandozeilenoptionen -c core.autocrlf=false -c core.eol=native. Dadurch überschreiben geerbte System- oder globale Zeilenendeneinstellungen den Klon-Worktree nicht gegen den isolierten NEXUS-Status. Die Optionen werden nicht in die Repository-Konfiguration geschrieben und ändern keine Benutzereinstellungen. .gitattributes und gespeicherte CRLF-Inhalte bleiben wirksam; externe Diff- oder Textkonverter werden nicht aktiviert.

## Gegenprüfung J05 · R2 · Bestätigten Inhalt binden

git-commit-preview (nur Projekt-ID) erstellt im Hauptprozess eine einmalige Referenz. Sie bindet Projekt-ID, Projektstamm, HEAD-Ref, Branch bzw. losgelösten Stand, Commit-ID, exakte Indexeinträge (Pfad, Modus, Objekt-ID, Stufe) und einen isolierten Baum aus einer Kopie des echten Index. git-commit (Projekt-ID, Nachricht, Referenz, Bestätigungen) prüft die Referenz, HEAD und Indexstand erneut; Pfade, fremde und sensible Einträge kommen aus der Servervorschau. Der Commit entsteht über commit-tree mit deaktivierten Hooks und Signaturprogrammen; die Referenz wird per update-ref mit altem Wert (CAS) aktualisiert. Der echte Index wird nie zurückgesetzt und bei Abweichung nicht verändert. Bei Abweichung wird die Referenz verworfen; die Oberfläche verlangt eine neue Vorschau. Eigene Vormerkungen werden als exakte Indexeinträge geführt; fremde oder teilvorgemerkte Einträge werden vor git add abgewiesen. Git-Schreiboperationen je Repository sind im Hauptprozess serialisiert. Namensfilter ersetzen keinen vollständigen Geheimnisschutz.

## Gegenprüfung J05 · R1 · Ignorierte Dateien schützen

switchBranch übergibt git switch --no-overwrite-ignore. Eine lokale ignorierte Datei darf deshalb nicht durch die versionierte Fassung eines Zielbranches ersetzt werden. Meldet Git eine Kollision oder fehlt die Option in der Git-Version, bricht der Wechsel vor jeder Änderung ab; HEAD, Index, Branch und lokale Dateien bleiben unverändert. Es gibt weiterhin kein stash, kein autostash und keine Bereinigung.

## Beta J05 · Branches

git-branches (nur Projekt-ID), git-create-branch und git-switch-branch (Projekt-ID und Branchname) sind neue Benutzerkanäle. Schreibkanäle sind während eines Klons oder Agentenauftrags gesperrt; die Projektidentität wird vor und nach jedem Git-Aufruf geprüft. Branchnamen validiert shared/project.ts (validBranchName, gitBranchRequest): 1 bis 200 Zeichen nach Trim, keine Steuerzeichen, Leerzeichen, ~ ^ : ? * [ \, kein .., //, @{, führender Strich, abschließender Punkt, .lock-Komponenten, @ oder HEAD sowie keine Bidi- oder einzelnen Surrogatzeichen; Unicode bleibt erlaubt. createBranch legt nur refs/heads an (git branch --no-track -- <name> HEAD), verweigert leere Repositorys und deaktiviert Hooks über core.hooksPath auf dem Nullgerät. switchBranch prüft vorhandenen lokalen Branch und sauberen Status; ungelöste Konflikte, Index- oder Arbeitsbaumänderungen und neue Dateien werden vor dem Aufruf abgewiesen. git switch läuft mit --no-guess, submodule.recurse=false, rebase.autoStash=false und deaktivierten Hooks; es gibt kein stash, kein autostash und keine automatische Bereinigung. Keine Netzabfragen und keine Remote-Branches. Git läuft ohne Shell in der isolierten Umgebung (GIT_CONFIG_NOSYSTEM=1, GIT_CONFIG_GLOBAL auf dem Nullgerät, GIT_TERMINAL_PROMPT=0). Die Oberfläche blockiert den Wechsel zusätzlich bei ungespeichertem Editorentwurf; Fehlermeldungen nennen keine Konfigurationsdetails.

## Beta J04 · Gezielt vormerken und committen

git-stage und git-commit sind neue Benutzerkanäle mit strikten Schemas: Projekt-ID, 1 bis 1000 eindeutige Pfade bis je 4096 Zeichen, Commit-Nachricht bis 4000 Zeichen ohne Steuerzeichen und je ein Wahrheitswert für fremde und sensible Bestätigung; beide sind während eines Klons oder Agentenauftrags gesperrt. Vormerken akzeptiert nur Pfade, die im frischen Status als Arbeitsbaumänderung oder neue Datei stehen; Konflikte sind ausgenommen. Git läuft ohne Shell in der isolierten Umgebung (GIT_CONFIG_NOSYSTEM=1, GIT_CONFIG_GLOBAL auf dem Nullgerät, GIT_LITERAL_PATHSPECS=1, GIT_TERMINAL_PROMPT=0), Pfade stehen wörtlich hinter --. Index vorher und nachher werden verglichen und als Daten zurückgegeben. Hooks gelten als mögliche Codeausführung und sind über core.hooksPath auf dem Nullgerät sowie --no-verify abgeschaltet; commit.gpgsign=false verhindert Signaturprogramme, gc.auto=0 und maintenance.auto=false Wartungsjobs. Benutzername und E-Mail werden nur lesend per git config --get aus der Git-Konfiguration gelesen und als -c-Argumente an commit übergeben; fehlende Angaben führen zu einer Meldung. Sensible Namen nutzen dasselbe Muster wie die Dateisperre (shared/project.ts); fremd vorgemerkte Pfade und sensible Namen müssen vor dem Commit ausdrücklich bestätigt werden. commit prüft die exakte Gleichheit von bestätigter Liste und aktuellem Index und bricht bei Abweichung ohne Indexänderung ab. Abbrechen im Formular ruft kein Git auf. Git-Aktionen sind ausdrückliche Benutzerhandlungen und an keine Editor-Schreibfreigabe gebunden; Agenten haben keinen Zugriff auf die Kanäle. Grenzen: Repo-lokale Filterdefinitionen in .git/config können beim Vormerken weiterhin Programme starten, weil git add Clean-Filter anwendet; nur vertrauenswürdige Repositorys öffnen. Branches, Fetch/Pull und Push sind in J05 bis J07 umgesetzt; Konfliktlösung folgt mit J08. Ein Commit wird nicht automatisch zurückgenommen.

## Beta J3 · Repository öffnen und klonen

clone-repo, cancel-clone und pick-clone-target sind neue Benutzerkanäle; clone-repo ist durch ein striktes Schema begrenzt (Quelle und Ziel je höchstens 2048 Zeichen) und während eines laufenden Klons oder Agentenauftrags gesperrt. core/clone.ts lässt nur HTTPS ohne Benutzerangaben, SSH (ssh://… und git@host:pfad) und absolute lokale Pfade zu; http, file, git, ext, führende Striche, Steuerzeichen sowie Abfrage- und Anhangdaten werden abgewiesen. Zugangsdaten in der Adresse sind verboten; HTTPS mit Benutzername wird abgewiesen, weil dort häufig Token stehen. Die Anmeldung überlässt NEXUS dem System: globale und System-Konfiguration von Git bleiben geladen (Credential Helper, SSH-Agent), GIT_TERMINAL_PROMPT=0 verhindert Terminalabfragen. Der Aufruf nutzt keine Shell und übergibt Quelle und Ziel nach --. Protocol-Freigaben beschränken sich auf https, ssh und file; --no-recurse-submodules und -c submodule.recurse=false verhindern automatische Submodule. Ziel muss ein vorhandener, leerer Ordner ohne Verknüpfung sein und darf weder Dateisystemstamm noch UNC-Pfad sein; belegte Ziele werden vor dem Start abgewiesen, fremde Daten bleiben unangetastet. Abbruch und Zeitlimit beenden nur den eigenen Kindprozess samt Prozessgruppe (POSIX) beziehungsweise Prozessbaum (Windows taskkill). Unvollständige Zielordner werden nicht automatisch gelöscht. Adressen mit Zugangsdaten werden vor dem Aufruf abgewiesen und gelangen nicht in Fehlermeldungen.

## Beta M1/M2 · Zentrale Rechteprüfung und Datei- und Prozessgrenzen

Die Positionsrichtlinie enthält 15 Einzelrechte; elf neue (Dateien lesen, anlegen, bearbeiten, löschen, Terminal, Programme starten, Git, Abhängigkeiten installieren, Aufgaben delegieren, Wissen bearbeiten, kostenpflichtige Modelle) gelten ohne Freigabe als verboten. shared/api.ts lehnt unbekannte Felder und Werte ab (strictObject, Enum allow/ask/deny). core/rights.ts ist die einzige Entscheidungsstelle; Abweichungen liegen in project_rights je Projekt, Rolle und Recht und werden nur über den Benutzerkanal save-project-right geändert (strikte UUID- und Enumsprüfung, Projekt und Position müssen existieren). Proposals prüft Dateien lesen, Dateien bearbeiten, Kontext und bei Online-Anbietern den Internetzugriff für Rolle und Projekt; ein Verbot wirkt auch beim direkten IPC-Aufruf propose-file. Agentenantworten werden nur als JSON mit dem Feld text angenommen; zusätzliche Felder wie policy oder rechte verwerfen die Parser. Modelltext kann weder Richtlinien noch Abweichungen ändern. Beim Vergessen eines Projekts werden seine Abweichungen gelöscht.

M02: Dateinamen mit id_ecdsa, id_dsa, .ppk oder .kdbx sind gesperrt; der Editor verweigert Dateien mit Setuid-, Setgid- oder Sticky-Bit. Git öffnet eine .git-Datei nur, wenn ihr Ziel ohne Verknüpfungen im Projektstamm bleibt; Symlinks und ungültige Inhalte werden abgewiesen. Git prüft die Projektidentität vor und nach jedem Aufruf; der Editor prüft sie vor jeder Operation. Die Benutzer-Shell bleibt von Agentenprozessen getrennt; Agenten starten nur die festen CLI-Aufrufe. Die Pfadprüfung schützt weiterhin nicht vor gezieltem gleichzeitigem Austausch durch andere lokale Prozesse.

## Beta J2 · Git-Ansicht und Diff

Der neue IPC-Kanal git-diff nimmt nur Projekt-ID, Pfad und Art (worktree, index, new) an. Der Hauptprozess akzeptiert einen Pfad nur, wenn er im aktuellen Status steht, übergibt Pfade wörtlich (GIT_LITERAL_PATHSPECS=1) hinter -- und startet Git weiter ohne Shell. --no-ext-diff, --no-textconv, --no-pager und --no-color verhindern externe Diff-Programme, Textkonverter und Pager; die Umgebung enthält keine GIT_TRACE- oder GIT_EXTERNAL_DIFF-Variablen. --numstat erkennt Binärdateien, für die kein Inhalt zurückkommt; Textdiffs sind auf 512 KiB gekürzt, die Laufzeit auf 10 Sekunden begrenzt. Status und Diff werden nicht protokolliert. Schreibbefehle folgen erst in J04.

## Beta J1 · Git-Status lesen

Der neue IPC-Kanal git-status akzeptiert nur eine Projekt-ID. Der Hauptprozess löst sie gegen die registrierte Projektliste mit Identitätsprüfung auf und startet Git mit fester Argumentliste ohne Shell (execFile, shell:false). Nur Projekte mit eigenem .git im Stamm werden gelesen; Unterordner eines anderen Repositories werden abgewiesen. Die Umgebung setzt GIT_TERMINAL_PROMPT=0, GIT_OPTIONAL_LOCKS=0, GIT_CONFIG_NOSYSTEM=1, GIT_CONFIG_GLOBAL auf das Nullgerät und GIT_CEILING_DIRECTORIES auf das Elternverzeichnis; -c core.fsmonitor=false, -c protocol.allow=never und --no-optional-locks verhindern Monitor-Hooks, Transporte und Indexschreibzugriffe. Die Ausgabe ist auf 8 MiB und 10 Sekunden begrenzt. Dateien und Index bleiben unverändert; Schreibbefehle folgen erst in J04.

## Beta I3c · Dateianlage und Neustart separat absichern

Bei der Dateianlage sind leere Segmente einschließlich führender Schrägstriche verboten. Der Test prüft die ausbleibende Anlage unabhängig von der Editorprüfung.

## Beta I3a · Agentenvorschläge pro Datei autorisieren und prüfen

Der neue Kanal propose-file benötigt eine native Einzelfreigabe. Die Anwendung übermittelt Dateinamen, ganzen Dateitext, Auftrag und Rollenhinweise. Die Projektwurzel wird nicht als Arbeitsverzeichnis der CLI gesetzt. Das Modell bekommt über diesen Kanal keine Schreibfunktion. Nur JSON mit einem Textfeld kann in die Vorschau gelangen. Externe Dienste können übermittelte Inhalte nach eigenen Regeln verarbeiten. Keine Geheimnisse senden.

## Beta I2a · Schreibfreigabe, Versionsprüfung und Rücknahme absichern

Die Freigabe endet beim Sperren, Vergessen oder Beenden. Schreibzugriff erfordert eine Bestätigung im Hauptprozess. Die letzte Ersetzung kann bei unveränderter Datei während der Sitzung zurückgenommen werden. Umbenennung erhält die einfachen Modusbits, spezielle Metadaten und ACLs können sich ändern. Die Prüfung ist keine Sperre gegenüber externen Programmen.

## Beta I1 · Lokale Projektordner und begrenzten Dateizugriff einführen

Nur der native Ordnerdialog registriert Verzeichnisse. IPC akzeptiert für Dateien Projekt-ID und relativen Pfad. Versteckte Namen, einige Schlüsseldateien, Verknüpfungen und Sonderdateien sind ausgeschlossen. Nur vertrauenswürdige lokale Projekte wählen. Der Namensfilter erkennt nicht alle Geheimnisse. Die Pfadprüfung schützt nicht vor gezieltem gleichzeitigem Austausch ganzer Verzeichnisse durch andere lokale Prozesse.

## Beta H2 · Prüfentscheidung, Modellwechsel und Pausen ausführen

Der Hauptprozess prüft den vollständigen Plan inklusive Alternative sowie Online-, Kontakt-, Kontext- und Reviewrechte vor Start und Fortsetzung. Profile mit geplanter Alternative benötigen das Recht „Aufgaben delegieren“. Ist es verboten, plant NEXUS keine Alternative. Nur die vorab geplante Alternative kann übernehmen. Modelltexte dürfen weder Adressen noch Profilkennungen vorgeben. Antrag und Stimme werden als Daten ausgewertet und lokal protokolliert. Eine solche Modellentscheidung ist keine Benutzerfreigabe.

## Beta G3 · Modellwahl und begrenzte Hochstufung je Schritt

Nur Modellstufen der festgelegten Auswahl werden als eigene CLI-Argumente übergeben. Anbieter und Berechtigungen lassen sich über die Antwort nicht ändern. Die Stufenfreigabe gilt pro Profil und Aufgabe.

## Beta G2 · Lokale Modelladapter und Streaming prüfen

Feste Loopback-Ziele auf 11434 und 1234 ohne Redirects. Nur vertrauenswürdige lokale Dienste betreiben. Ein vorgeschalteter Proxy kann seinen tatsächlichen Ausführungsort verschleiern. Keine Schlüssel oder automatischen Online-Ersatzaufrufe.

## Beta G1 · Gemeinsame Anleitungen pro Schritt prüfen

Der Snapshot liefert geprüfte Skill-Texte. Nur direkte Ordner und reguläre Dateien bis 8 KiB in skills werden geladen. Die Anleitungen bleiben Daten ohne eigene Tools oder Berechtigungen. Der Hauptprozess ermittelt die Texte selbst.

## Beta G2a · Manuelle Aufträge und Antworten lokal zuordnen

Der Aufruf `manual-chat` erlaubt nur einen Auftrag oder eine Antwort in einem bestehenden Raum mit bis zu 48.000 Zeichen. Aufträge schreiben den bestätigten Text in die Systemzwischenablage. Es gibt keinen Lesezugriff auf die Zwischenablage. Antworten tragen eine Herkunftsangabe. Beide Einträge bleiben ohne Zustellung und ohne Terminalsteuerung.

## Beta F2 · Chataktivität der letzten 24 Stunden

Der Dashboard-Abruf enthält zusätzlich Raumtitel, IDs, Zähler und Zeitpunkte. Verbindungen enthalten Teilnehmer-IDs und Häufigkeiten. Nachrichtentexte, Fehlermeldungen, Anhänge und Rollenhinweise werden nicht abgefragt. Es erfolgt keine Zustellung.

## Beta F1 · Datenbasis für das Dashboard

Der parameterlose IPC-Aufruf `dashboard` liest lokale Daten. Die Projektion enthält Karten-ID, Titel, Status, Priorität, Fortschritt, Änderungszeit und gegebenenfalls den Entscheidungstyp. Beschreibungen, Antworten, Fragen, Pläne und Ereignistexte bleiben aus der Antwort ausgeschlossen. Messwerte kommen nur als Summen und Verfügbarkeitsangaben zurück.

## Beta E2 · Vorlagen und Aufgabenbeschreibung

Der bestehende Positionsaufruf akzeptiert zusätzlich bis zu 600 Zeichen Beschreibung. Das Feld ist lokal und wird weder automatisch Teil eines Auftrags noch einer Profildatei. Alle Vorlagen beginnen bei viermal „Vorher fragen“.

## Beta E1 · Zwischenstand zum Profilaustausch

Der bestehende IPC-Aufruf save-team erhält die Aktion import-profiles. Der Hauptprozess prüft Name, Anbieter, Modell und Hinweise, verwirft weitere Felder und blockiert Änderungen während eines Auftrags. Positionsrechte, Freigaben, Identitäten und Aktivstatus können über diese Aktion nicht vorgegeben werden. Die lokale Dateiauswahl bleibt im Renderer. Das Format ist unverschlüsselter Klartext.

## Beta D2 · Prüfplan und lokale Fehlerentwürfe

Der Prüfplan und die Einzelentwürfe enthalten ausschließlich validierte Umgebungsangaben, feste Texte, Bewertungen und Platzhalter. Namen der geladenen Dateien werden weder übernommen noch versendet. Es gibt keine automatische Veröffentlichung oder Modellabfrage.

## Beta D1 · Zwischenstand zum Berichtsvergleich

Der lokale Leser akzeptiert höchstens 16 KiB je Datei. Er rekonstruiert den vollständigen Export aus bekannten Feldern und weist abweichenden Inhalt zurück. Es gibt weder Markdown-Ausführung noch einen neuen IPC-Kanal. Bearbeitete Berichte oder andere Formate müssen neu aus NEXUS exportiert werden.

## Beta B · Lokale Testliste für zwei Rechner

Der lokale Webspeicher enthält nur die Prüfschlüssel und Bewertungen. Das Speichern des Markdown-Berichts verwendet einen lokalen Blob. Es gibt keine automatische Verbindung zu einem Issue-Tracker und keine Erfassung persönlicher Freitexte. Eine manuell eingereichte Fehlermeldung muss vor dem Absenden geprüft werden.

## Beta B · Zwischenstand zum Testbericht

Der bestehende Snapshot liefert zusätzlich App-Version, Betriebssystemfamilie, Architektur und Paketstatus. Es gibt keinen neuen Befehl für Dateizugriff oder Versand. Die Berichtsfunktion erzeugt alle Zeilen aus festen Titeln, bekannten Ergebnissen und eingeschränkten Versions- und Plattformwerten. Gesprächsdaten, Anmeldestatus, Profilnamen und Pfade gehören nicht zum Bericht.

## 8c

Keine Veröffentlichungsrechte und keine Signaturschlüssel im Workflow. Windows bleibt unsigniert. Die Mac-Testfassung nutzt eine Ad-hoc-Signatur ohne Hardened Runtime oder Notarisierung und ist nicht für öffentliche Verteilung freigegeben.

## 8b

Die Paketliste begrenzt die Anwendung auf gebaute Dateien und produktive Abhängigkeiten. Der Pakettest nutzt einen separaten Profilordner. Die Deinstallation löscht keine Nutzerdaten. Vor einer öffentlichen Ausgabe signieren.

## 8a

Ungültige IPC-Eingaben melden den betroffenen Feldnamen ohne Nutzwerte. Tests decken unerlaubte Felder, doppelte Wissensreferenzen, Archivregeln und den Ausschluss mitgebrachter Importrechte ab.

## 7c

Standardanbieter ohne benanntes Profil erhalten keinen Wissenskontext. Die Auftragsdatenbank speichert die Auswahl als ID, Versionsnummer und Textmodus. Bei Archivierung, Löschung oder geänderter Version muss ein neuer Auftrag gestartet werden.

## 7b

Import und Export sind an den Dateidialog beziehungsweise Download des Renderers gebunden. Die IPC akzeptiert keine Dateipfade. Fehlerhafte Referenzen führen zum Rollback. Importierte Einträge sind privat und im Graphen verborgen.

## 7a

Leere Freigaben sind der Standard. Bereich und aktive Profile werden im Hauptprozess geprüft. Versionskonflikte verhindern Überschreiben. Löschen entfernt die Revisionen logisch aus der Datenbank.

## 6d

Die Wiedergabefunktion arbeitet ohne IPC auf einer Kopie der sichtbaren Ereignisse. Während des Replays ist die Direktchat-Aktion im Graphen deaktiviert. Die Anzeige pausiert keine extern laufenden Aufträge. Exporte enthalten Klartext und werden nur auf Wunsch ausgelöst. HTML maskiert Markup, CSV markiert potenzielle Formeln als Text.

## 6c

Dokumentverweise und Tags sind reine Textdaten. NEXUS öffnet keine Dateien oder Links. Der Zeitfilter blendet heutige Zuordnungen aus.

## 6b

Die Karte lädt ausschließlich lokale Bibliotheken. Der PNG-Export enthält sichtbare Beschriftungen. Ein Doppelklick öffnet oder erstellt einen Direktchat ohne Versand.

## 6a

Die Graph-IPC akzeptiert keine Parameter. Sie liest gespeicherte Inhalte, verändert keine Zustellungen und liefert keine Rollenanweisungen oder CLI-Rohdaten. Neue Teilergebnisse bleiben im lokalen Aufgabenverlauf auch nach erneutem Start erhalten.

## 5f

Nur der Hauptprozess schreibt Checkpoints. Vor der Fortsetzung prüft er Version, Voraussetzungen, Besetzung, Rechte und Restbudget erneut. Die Wiederherstellung startet keinen Modellaufruf. Der globale Stopp beendet den Lauf ohne Fortsetzung.

## 5e

Der Formularstatus kann die Abnahme von Agentenergebnissen nicht umgehen. Die Freigabe prüft die Voraussetzungen erneut. Entscheidungsgründe bleiben lokal.

## 5d

USD-Limits blockieren Pläne mit Codex. Bei eingeschalteter Messgrenze hält fehlende Telemetrie weitere Schritte an. Rohdaten der CLI werden nicht gespeichert.

## 5c

Für ein Review brauchen alle Beteiligten Rechte für Online-Aufrufe, Kontakt, Kontext und Review. Ein gesperrtes Recht verhindert den gesamten Start.

## 5b

Der Hauptprozess prüft den angezeigten Plan, die Version und alle Online-Rechte erneut. Die laufende Aufgabe sperrt Planänderungen. Ein Stopp verwirft nachträgliche Antworten.

## 5a

Die Main-IPC prüft Eingaben, Version, aktive Profile, Räume und Abnahme. Artefakttexte öffnen keine Dateien.

## 4d

Automatische Übergabe ist zunächst aus. Die Empfängerfolge wird vor der Ausführung anhand der Nachricht geprüft. Online-, Kontakt-, Kontext- und Review-Rechte gelten für alle Schritte. Jedes Profil außer dem letzten benötigt „Aufgaben delegieren“. Pro Profil ist nur ein Aufruf erlaubt. Die Obergrenze liegt bei acht und das Gesamtzeitlimit bei maximal 900 Sekunden. Das Limit je CLI-Prozess bleibt zusätzlich bestehen. Duplizierte Antworten pausieren weitere Schritte. Limits betreffen CLI-Aufrufe, keine garantierten Token- oder Geldbeträge.

## 4c

Das neue Kontaktrecht gilt auf beiden Seiten einer Weitergabe. Die Kontextfreigabe gilt auch für das zitierte Profil. Vorhandene Positionen fragen vor dem ersten Kontakt standardmäßig nach. Unbekannte oder mehrdeutige Erwähnungen nach einem Leerzeichen oder am Textanfang sperren den Versand.

## 4b

create-room, read-room und post verwenden die geprüfte IPC-Brücke. Vor einer Anfrage gelten Profilstatus, CLI-Anmeldung, Online- und gegebenenfalls Kontextrecht. Die Raumhistorie bleibt lokal.

`read-window` nimmt nur Raum-ID, optional eine Nachricht des Threads und einen Bezugspunkt an. Die Menge legt der Hauptprozess fest. Eine Nachricht aus einem anderen Raum wird als Thread abgewiesen.

## 4a

Offene Zustellungen werden nach Neustart pausiert. Das Lesen führt keine Aufrufe aus. Keine Garantie einer genau einmaligen externen Verarbeitung nach Prozessabbruch.

## Phase 3b · Regeln für Textaufträge

Pro Position gelten Regeln für Online-Modellaufrufe, die Teilnahme am Review und die Übertragung früherer Nachrichten. Alle ausgewählten Profile müssen die jeweilige Aktion zulassen. Einmalige Freigaben erteilt der Benutzer im nativen Dialog mit „Abbrechen“ als Vorauswahl. Ein Abbruch hinterlässt keinen Auftrag. Fehlende Zustimmung und inaktive oder archivierte Profile blockieren die Ausführung. Ein Profil kann über seine Eingabefelder keine Positionsrechte setzen.

Historische Kopien bewahren die frühere Modellkennung. Bei Folgefragen prüft NEXUS den aktuellen Aktivitätsstatus, die Positions- und Anbieterzuordnung sowie die aktuellen Positionsregeln erneut. Ein Wechsel zu einem anderen Anbieter oder einer anderen Position erfordert einen neuen Auftrag. NEXUS wechselt bei Deaktivierung eines ausgewählten Profils nicht automatisch auf den Standardzugang.

Die Regeln sind auf die zugeordneten Profile beschränkt. Der Benutzer kann weiterhin direkt ohne Profil arbeiten, bestätigt aber jeden Start. Organisationseinheiten sind keine Zugriffsgrenzen. Die Regeln ersetzen weder Systemrechte noch Kostenbudgets. Es gibt keine Freigabeschalter für Dateiänderungen, Git oder Shell-Aufträge von Agenten in dieser Phase.

## Weitere Grenzen

- Das Speichern eines Profils löst keine Modellanfrage aus. Name, Position und Rollenhinweise gehen beim Start an den zugehörigen Anbieter. Im Review kann die Entwurfsantwort Inhalte dieser Hinweise wiedergeben. Keine Geheimnisse eintragen. Das lokale Profil und seine früheren Fassungen in Aufträgen sind unverschlüsselt. Ein Profil kann durch Rollenhinweise keine NEXUS-Berechtigungen oder Terminalzugriffe erhalten.
- Die IPC-Operation save-team akzeptiert ausschließlich die festgelegten Felder für Einheiten, Positionen, Profile, Kopien und Statuswechsel. Modellkennungen werden beim Speichern und vor der Ausführung geprüft. Der Hauptprozess übergibt sie ohne Shell als einzelnes Argument. Die CLI-Kontoprüfung gilt auch für Aufträge mit Profil.

- Für Folgefragen akzeptiert der Hauptprozess nur Verweise auf Nachrichten aus einem abgeschlossenen Auftrag. Er prüft Absender, Modus, Anbieter, Verfügbarkeit und Textumfang. Er liest die Originaltexte aus SQLite. Die Auswahl ist eine Freigabe zur Übermittlung an die aktuellen CLI-Konten. Die Identität früherer Konten wird nicht erfasst. Nach Kontowechsel die Zielkonten prüfen. Ausgewählte Texte können ihrerseits Zitate aus älteren Gesprächen enthalten.

- Für die Live-Vorschau gelangen ausschließlich ausdrücklich als Antworttext erkannte Anbieterereignisse in die Oberfläche. Werkzeugdaten, interne Ereignisse und rohe CLI-Protokolle werden nicht als Vorschau angezeigt. Vorläufige Texte lösen weder Terminaleingaben noch weitere Aufträge aus.

- Der Renderer erhält keinen direkten Node-Zugriff. Navigation und neue Fenster sind gesperrt. Der Hauptprozess prüft Absender, Hauptframe und IPC-Daten. Für xterm.js sind Inline-Stile zugelassen. Skripte bleiben auf lokale Ressourcen beschränkt.
- Das Benutzerterminal erlaubt über seine Eingabe beliebige lokale Befehle mit den Rechten und Umgebungsvariablen des Benutzers. Ein kompromittierter Renderer wäre damit kritisch. Die Shell-Auswahl und das feste Startverzeichnis begrenzen ausschließlich den Start, nicht die anschließenden Befehle. CLI-Ausgaben werden nur als Text dargestellt. Der Orchestrator erhält keine Terminalfunktionen.
- Das Tab-Limit beträgt sechs. Beim Schließen der App werden die verwalteten PTYs beendet. Eigenständig abgekoppelte Prozesse können weiterlaufen. „Auftrag stoppen“ betrifft nur den laufenden KI-Auftrag. NEXUS zeichnet Terminaldaten nicht in der SQLite-Historie auf. Die Shell selbst kann Befehle speichern.
- Nur vertrauenswürdige lokale CLI-Installationen verwenden. Authentifizierung bleibt in der CLI. Keine Cookies, Tokens oder Zugangsdaten in der NEXUS-Datenbank.
- Jeder Auftrag erfordert eine bewusste Benutzeraktion. Im Review geht der Auftrag an beide Anbieter und der Entwurf an den zweiten. Kontingente und Vertragsbedingungen der Konten gelten. Kein automatischer Wechsel auf API-Abrechnung.
- Die erste Stufe ist für Textaufträge vorgesehen. Ein separates Arbeitsverzeichnis und schreibgeschützte Ausführung ersetzen keine vollständige Betriebssystem-Isolation. Codex startet zusätzlich ohne Shell- und Bildwerkzeug, siehe „Lesezugriff von Codex sperren“. Keine vertraulichen Daten oder fremden, ungeprüften Anweisungen verwenden.
- Die lokale Historie ist unverschlüsselt. Betriebssystemkonto schützen und nur bei geschlossener App sichern oder löschen.
- Vor einer Produktivfreigabe sind insbesondere Prozessbaumabbruch, Rechteprüfung, Datenabfluss, manipulierte Ausgaben und Betriebssystemunterschiede gesondert zu prüfen.
