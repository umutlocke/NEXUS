# Beta 7 · Projekte und Dateien

## Ein Projekt öffnen

In der Seitenleiste **Projekte → Ordner öffnen** wählen. Nur einen vertrauenswürdigen lokalen Projektordner auswählen. Den Vorgang für weitere Projekte wiederholen und über die Ordnerliste wechseln. **Vergessen** entfernt den Verweis aus der lokalen Datenbank. Die Dateien bleiben erhalten.

Ein Projekt ist hier ein gespeicherter Ordner. Chats, Wissen, Profile und Aufgaben gehören weiterhin zum lokalen NEXUS-Profil. Der Wechsel ändert weder das Terminalverzeichnis noch die CLI-Arbeitsordner. Es gibt keine automatische Synchronisierung mit GitHub.

## Repository klonen

Im Projektfenster **Klonen** wählen. Eine HTTPS-, SSH- oder lokale Repository-Adresse eingeben, mit **Ziel wählen** einen vorhandenen, leeren Ordner auswählen und **Klonen starten**. Der gewählte Ordner wird im Hauptprozess an Pfad und Verzeichnisidentität gebunden; vor dem Start prüft NEXUS Identität und Leerstand erneut und weist einen abweichenden oder ausgewechselten Zielpfad ab. Danach öffnet NEXUS den Klon als schreibgeschütztes Projekt. Während des Klonens bricht **Klonen abbrechen** den Vorgang ab; ein unvollständiger Zielordner bleibt dabei liegen. **Zurück** schließt das Formular.

Zugelassen sind nur `https://…`, `ssh://…`, `git@host:pfad` und absolute lokale Pfade. Keine Zugangsdaten in der Adresse: Anmeldungen laufen über den Git-Anmeldespeicher und den SSH-Agenten des Systems; NEXUS fragt nicht im Terminal. Abfrage- oder Anhangdaten, `http`, `file`, `git` und `ext` werden abgewiesen. Submodule werden nicht automatisch geladen. Belegte, fehlende oder verlinkte Zielordner und ein Dateisystemstamm werden vor dem Start abgelehnt; fremde Dateien bleiben unverändert. Für den Checkout setzt der Klon nur für diesen Aufruf `core.autocrlf=false` und `core.eol=native`; globale Git-Einstellungen werden weder geändert noch in das neue Repository geschrieben. LF, CRLF und Regeln aus `.gitattributes` bleiben wirksam, und der Klon erscheint mit dem Git-Reiter sofort sauber. Netzwerkbefehle wie Fetch und Push fehlen weiterhin.

## Git-Status und Diff lesen

Im Projektfenster zwischen **Dateien** und **Git** wechseln. Der Reiter **Git** zeigt den Branch und die Änderungen, getrennt nach **Konflikte**, **Index**, **Arbeitsbaum** und **Neu**. Der Kreis neben dem Branch liest den Status neu. Ein Klick auf eine Änderung öffnet rechts den Textdiff; **Diff schließen** führt zurück. Umbenennungen erscheinen als alter → neuer Name und im Diff als `rename from` und `rename to`. Binärdateien zeigen keinen Text, sehr große Diffs enden nach 512 KiB mit dem Hinweis „gekürzt“. Nur lokale Repositorys mit eigenem `.git` im Projektstamm; Netzabfragen, externe Diff-Programme und Textkonverter bleiben aus. Beim Lesen ändern sich weder Dateien noch Index.

## Änderungen vormerken und committen

Im Reiter **Git** bei einer Änderung im Arbeitsbaum oder einer neuen Datei das Kästchen setzen und **Vormerken** wählen. NEXUS zeigt danach den Indexvergleich (vorher/nachher, neu vorgemerkte und entfernte Pfade). Bereits vorgemerkte Dateien, die nicht in dieser Sitzung ausgewählt wurden, erscheinen als **fremd**, sensible Namen wie `.env`, `.env.production`, `.npmrc` oder Schlüsseldateien als **sensibel** – auch in Unterordnern und auf beiden Seiten von Umbenennungen. Die Warnung erscheint bereits bei der Auswahl vor dem Vormerken und erneut in der Commit-Bestätigung; Dateiinhalte werden nie in Meldungen übernommen. Der Namensfilter ist ein Hinweis und kein vollständiger Geheimnisschutz. Konflikte lassen sich hier nicht vormerken.

Eine Commit-Nachricht eingeben und **Commit prüfen** wählen. Die Bestätigung wird im Hauptprozess an Projekt, Referenz, HEAD und den exakten Indexstand mit Inhalt, Dateimodus und beiden Seiten von Umbenennungen gebunden und listet alle vorgemerkten Dateien; bei fremden Vormerkungen oder sensiblen Namen erscheint je ein Kästchen, das vor dem Commit gesetzt werden muss. **Commit ausführen** legt genau den bestätigten Baum per `commit-tree` und abgesichertem Referenzupdate an; **Abbrechen** schließt nur die Bestätigung und lässt Index und Vormerkungen unverändert. Ändert sich HEAD oder der Index zwischen Prüfung und Ausführung, bricht NEXUS ohne Commit ab und verlangt eine neue Bestätigung; der echte Index wird nie zurückgesetzt. Fremde oder teilvorgemerkte Einträge desselben Pfads werden beim erneuten Vormerken nicht überschrieben. Parallele Git-Schreiboperationen je Repository laufen nacheinander. Hooks, Signaturprogramme und Wartungsjobs laufen nicht. Vormerken, Commit und Branches setzen die Sitzungsfreigabe **Bearbeiten erlauben** voraus; ohne sie sind die Schaltflächen gesperrt und der Hauptprozess weist Git-Schreibaufrufe als schreibgeschützt ab. Die Freigabe gilt für Editor und Git-Schreiben; Agenten liefern weiterhin nur Vorschläge. Push und Konfliktlösung folgen später.

## Branches anzeigen, erstellen und wechseln

Im Reiter **Git** zeigt der Bereich **Branches** alle lokalen Branches; der aktive ist mit **aktiv** markiert. Ein Tag mit demselben Namen verändert weder Anzeige noch Markierung oder Wechsel. Im Feld **Neuer Branchname** einen gültigen Namen eingeben und **Branch anlegen** wählen. Der neue Branch entsteht am aktuellen Commit, ohne den aktiven Branch zu wechseln; in einem Repository ohne Commit bleibt die Anlage gesperrt. Ungültige Namen (zum Beispiel mit Leerzeichen, `..`, `~`, `^`, `:`, `?`, `*`, `[`, `\`, führendem `-`, `.lock`, `@` oder `HEAD`) werden abgewiesen.

**Wechseln** ist nur bei sauberem Arbeitsbaum und Index erlaubt. Vorgemerkte, geänderte oder neue Dateien, ungelöste Konflikte und ungespeicherte Editorentwürfe blockieren den Wechsel mit einem Hinweis; der aktive Branch und alle Änderungen bleiben erhalten. Auch eine lokale ignorierte Datei wird nie überschrieben: `git switch` läuft mit `--no-overwrite-ignore` und bricht bei einer Kollision oder fehlender Git-Unterstützung ab. Nach erfolgreichem Wechsel werden Editor, Diff und Commit-Bestätigung zurückgesetzt. NEXUS legt nichts versteckt ab (kein `stash`, kein `autostash`) und bereinigt nichts automatisch. Hooks laufen nicht; Netzabfragen und Remote-Branches bleiben aus.

## Rechte je Position und Projekt

Unter **Agenten verwalten → Positionen & Rechte** hat jede Position 15 Einzelrechte: Internetzugriff für Online-Modelle, Review-Teilnahme, frühere Nachrichten, Kontakt zu anderen Agenten sowie Dateien lesen, anlegen, bearbeiten und löschen, Terminal, Programme starten, Git, Abhängigkeiten installieren, Aufgaben delegieren, Wissen bearbeiten und kostenpflichtige Modelle. Jedes Recht steht auf **Erlauben**, **Vorher fragen** oder **Verbieten**. Die vier Grundrechte beginnen bei „Vorher fragen“, die übrigen elf bei „Verbieten“. Alte Positionen behalten ihre bisherigen Einstellungen und erhalten keine neuen Freigaben. Rechte gelten für Agenten; die Benutzer-Shell bleibt getrennt.

Im Projektfenster zeigt der Reiter **Rechte** jede Position mit ihrer Regel für dieses Projekt. **Standard** übernimmt die Position; eine andere Auswahl speichert eine Abweichung nur für dieses Projekt und diese Rolle. Ohne Freigabe bleibt ein Recht verboten. Wird ein Projekt vergessen, entfallen seine Abweichungen. Ein Verbot wirkt auch dann, wenn ein Aufruf nicht über die Oberfläche kommt.

## Dateien bearbeiten

1. Im Explorer einen Unterordner öffnen und eine Datei auswählen. Der Pfeil führt eine Ebene nach oben. Der Kreis im Explorer aktualisiert die Liste, der am Editor lädt die Datei neu.
2. **Bearbeiten erlauben** im Systemdialog bestätigen. Die Freigabe gilt in dieser Sitzung für den Editor und für Git-Schreiben (Vormerken, Commit, Branch anlegen und Branchwechsel) und endet mit **Sperren**, **Vergessen** oder beim Beenden der App. Das Schließen des Projektfensters allein beendet die Freigabe nicht.
3. Für eine neue Datei im aktuellen Ordner einen Namen eingeben und **Anlegen** wählen. Dadurch entsteht sofort eine leere Datei. Eine bestehende Datei wird dabei nie überschrieben.
4. Text ändern und **Vergleichen** wählen. Links steht das Original, rechts der Vorschlag. Markiert ist der gesamte Bereich von der ersten bis zur letzten abweichenden Zeile. **Weiter bearbeiten**, **Verwerfen** oder **Änderungen speichern** wählen.
5. **Rückgängig** stellt die letzte Ersetzung der Sitzung wieder her, sofern sich die Datei nicht verändert hat. Das Anlegen einer leeren Datei lässt sich damit nicht rückgängig machen. Vor der Arbeit wichtige Dateien separat sichern.

Wenn die Datei inzwischen geändert wurde, bleibt der Entwurf im Editor. Den Entwurf bei Bedarf separat sichern, die Datei neu laden und die Änderungen zusammenführen. Externe Editoren und Git-Prozesse während des Speicherns pausieren.

## Einen Vorschlag anfordern

Eine gespeicherte Datei im freigeschalteten Projekt öffnen. Unter **Agentenvorschlag** ein aktives Profil mit Position auswählen und eine konkrete Änderung beschreiben. Voraussetzung sind die Rechte **Dateien lesen** und **Dateien bearbeiten** (nicht auf **Verbieten**); die Position beginnt bei beiden mit **Verbieten**, der Reiter **Rechte** kann sie je Projekt erlauben oder nachfragen lassen. Bei gesperrtem Kontext oder fehlender Onlineberechtigung bleibt die Anfrage gesperrt. Die einmalige Bestätigung prüfen. Dateiname, gesamter gespeicherter Inhalt, Rollenhinweise und Auftrag gehen an den Anbieter. Keine Geheimnisse senden. Onlineaufrufe können Kontingent verbrauchen.

Ein Vorschlag umfasst eine Datei und einen Aufruf. Währenddessen ist kein paralleler Modellauftrag möglich. Über **Vorschlag stoppen** abbrechen. Die Antwort muss ein JSON-Objekt mit genau einem Textfeld namens `text` sein. Nur die Vorschau wird aktualisiert. Vor dem Speichern auf ausgelassene Zeilen und unbeabsichtigte Änderungen prüfen.

## Grenzen und Tests

- UTF-8-Text bis 256 KiB, Agenteneingabe bis 24.000 Zeichen, Vorschlag bis 48.000 Zeichen. Gemischte Zeilenenden können vereinheitlicht werden.
- Pro Ordner maximal 2.000 sichtbare Einträge. Versteckte Dateien, einige sensible Namen, Schlüsselnamen wie `id_ecdsa` und `.ppk`, besondere Dateirechte und Verknüpfungen sind gesperrt. Eine `.git`-Datei wird nur gelesen, wenn ihr Ziel im Projekt bleibt. Das ist keine umfassende Erkennung vertraulicher Daten.
- Der Texteditor bietet keine vollständige Entwicklungsumgebung. Ordner anlegen, Löschen, Umbenennen und Mehrdateiänderungen sind ausgenommen; Git unterstützt Vormerken, Commit der bestätigten Indexliste sowie lokale Branches (anzeigen, anlegen, wechseln); Push, Fetch/Pull und Konfliktlösung fehlen. Repo-lokale Filter in `.git/config` können beim Vormerken weiterhin Programme starten; nur vertrauenswürdige Repositorys öffnen. Keine isolierte Projektumgebung für fremden Code.
- Klonen läuft höchstens fünf Minuten und nur einzeln. Abgebrochene Klone werden nicht automatisch gelöscht; den Zielordner vor einem neuen Versuch leeren. Netzabfragen an echte Remotes sind nicht Teil der Tests.
- Unter Windows und macOS jeweils mit einem eigenen Testordner und künstlichen Daten prüfen. Nach Neustart muss der Ordner sichtbar und wieder schreibgeschützt sein. Das Vergessen darf keine Projektdateien löschen.
- Automatisiert nach dem Build mit `node tests/project-ui.mjs` prüfen. Der Test ersetzt Anbieter und native Dialogantworten ausschließlich im Testprozess. Im Pakettest wird kein Agent aufgerufen. Der Git-Reiter mit Diff, Vormerken, Indexvergleich, Abbruch, fremder und sensibler Bestätigung und Commit, Branches (Anlage, ungültiger Name, blockierter Wechsel durch Datei und Entwurf, sauberer Wechsel), der Reiter Rechte und das Klonen (lokale Quelle, leeres Ziel, belegtes Ziel) werden an temporären Repositorys und einer Testposition ohne Remote geprüft.
