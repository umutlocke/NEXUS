# N03 bis N05 · Integration, Prüfung und Übergabe an Claude NEXUS 1

Branch: `claude/n03-n05-release-integration` · Ausgangspunkt: `codex/n05-startseite` 133ce03 und Beta-Upgrade 8f1979c, danach `main` 202e7b2 übernommen
Vorschlag für den Status: N03, N04 und N05 **teilweise**. Echte Signaturen, ein Release-Entwurf und macOS-Updates fehlen.
Bereit zur Integration: teilweise. Code-Stand 89138f9 ist auf Basis von `main` 202e7b2 vollständig geprüft. `main` steht inzwischen auf 8b316c2 mit J11d, dieser Stand ist noch nicht zusammengeführt.

Dieses Dokument fasst die Prüfung von N03a, N04a und N05a–c zusammen. Die Beschreibungen von Codex stehen in [N03](N03.md), [N04](N04.md) und [N05](N05.md).

## Änderungen für den Nutzer

Vorschlag für CHANGELOG.md, Abschnitt „Startseite und Updates“:

- **Startseite:** Neue Profile beginnen mit einer Startseite. Sie führt zu Aufträgen, Aufgaben, zuletzt hinzugefügten Projekten und Updates. Gespeicherte Ansichten bleiben erhalten.
- **Bewegung:** Die Animation lässt sich anhalten. Bei reduzierter Bewegung im System erscheint ein stehendes Bild.
- **Updates:** Die Startseite öffnet die Downloadseite auf GitHub für stabile Versionen, Beta-Versionen oder Testpakete.
- **Direktes Update unter Windows:** NEXUS sucht erst nach deinem Klick, prüft Prüfsumme und Signatur, fragt nach und sichert die Datenbank. Nutzbar ist das ab der ersten signierten Veröffentlichung.
- **Notstopp:** Ein Notstopp bricht auch ein laufendes Update ab. Danach startet keine Installation.
- **App neu starten:** In der installierten App verfügbar, solange kein Auftrag und kein Terminal offen ist.

## Verlauf

| Datum | Teilphase | Ergebnis | Commit |
|---|---|---|---|
| 01.01.2027 | Zusammenführung mit dem Beta-Upgrade | Ein Konflikt in `tests/beta-upgrade.mjs` gelöst | dd53103 |
| 01.01.2027 | N05c | Notstopp bricht das Update in jeder Phase ab | 6452fb0 |
| 01.01.2027 | N05a, N04a | Echter Neustart im gebauten Paket geprüft, auch im Release-Workflow | 8f20bd9 |
| 01.01.2027 | N03a, N05c | Echte Signaturen, Übergabe an den Installer und Rückweg geprüft | a5a21cd |
| 01.01.2027 | N05b | Animation bremst das Fenster nicht mehr | 7a69dff |
| 01.01.2027 | `main` mit L05b übernommen | Ohne Konflikt | b6d278a |
| 01.01.2027 | N05c | Signaturprüfung trotz geerbter PowerShell-7-Module | bed0b0d |
| 01.01.2027 | N05b | Erster Aufbau der Startseite beschleunigt | 89138f9 |

## Entscheidungen

- **Regel für den Zertifikatswechsel nicht gelockert.** Microsoft erneuert die Zertifikate täglich, sie gelten 72 Stunden. Gleich bleibt laut [Microsoft](https://learn.microsoft.com/en-us/azure/artifact-signing/concept-certificate-management) nur die Kennung des Profils. NEXUS verlangt zusätzlich denselben Aussteller und dessen Schlüssel. Ob Microsoft den Aussteller wechselt, steht dort nicht. Falls ja, lehnt NEXUS das Update ab und der Nutzer installiert von Hand. Das ist sicher, aber unbequem. Vor einer Lockerung mehrere echte Signaturen über einige Tage vergleichen.
- **Probelauf auf einem Wegwerf-Branch.** GitHub bietet „Run workflow“ erst an, wenn die Datei in `main` liegt. Deshalb lief eine Kopie auf `claude/n04-release-probe` mit Auslösung durch Push, festem Modus `probe` und ohne den Auftrag `draft`. Dieser Branch darf **nicht** integriert werden.
- **Zentrale Dokumente nicht geändert.** Die Texte dafür stehen hier.

## Fehler und Lösungen

| Symptom | Ursache | Lösung | Test |
|---|---|---|---|
| Update läuft nach einem Notstopp weiter und kann noch installieren | `halt` brach den Vorgang nicht ab | `halt` bricht ab und entfernt das Paket, `busy` achtet auf den Notstopp | `tests/update-ui.mjs`, schlug vorher fehl |
| Schaltfläche „Notstopp“ während der Sicherung abgewiesen | Sperre vor der Installation galt für alle Kanäle | `halt` ist ausgenommen | `tests/update-ui.mjs` |
| Leerer Ordner `update-*` bleibt zurück | Nur die Datei wurde gelöscht | Ordner wird mitentfernt | `tests/update-handoff.test.ts` |
| Sichtbares Fenster zeichnet mit Startseite nur 18 statt 160 Bilder je Sekunde | Rund 7.900 Ziffern und ein Schatten wurden je Bild neu gezeichnet | Planet in Ebenen, nur die fertige Kugel dreht sich. Die Ziffern malt `drawGlobe` einmal in ein Bild, der erste Aufbau dauert rund 0,4 statt 1,0 bis 1,6 Sekunden | `tests/letters-ui.mjs` verlangt mehr als 20 Bilder je Sekunde |
| Gültige Pakete werden abgelehnt, wenn `PSMODULEPATH` in anderer Schreibweise geerbt ist | Der Pfad von PowerShell 7 verdrängte den eigenen, `Get-AuthenticodeSignature` fehlte | `systemModules` entfernt alle Schreibweisen | `tests/update-handoff.test.ts`, auf GitHub gefunden |
| `capabilities-ui` und `dashboard-ui` finden die Eingabe nicht | Die App beginnt jetzt mit der Startseite | Tests öffnen zuerst die Eingabe | dieselben |
| `collab-ui` scheitert an „An Team senden“ | Feste Wartezeit von 1,5 s, versteckte Fenster zeichnen nur ein Bild je Sekunde | Test wartet auf die verlorene Antwort selbst | dieselbe |

## Fehlgeschlagene Wege

- Die Kugel nur in eine eigene Ebene zu legen reichte nicht. Die Drehung war flüssig, das erste Zeichnen blockierte weiter rund 0,7 Sekunden.
- Der erste Push der Probelauf-Kopie war ungültiges YAML, weil eine Bedingung mit einem Anführungszeichen begann. Die Datei auf diesem Branch war nie betroffen.

## Gemeinsame Änderungen

- **IPC:** neue Kanäle `releasePage`, `update-app` und `restartApp`. Der Kanal `halt` ist während der Installation erlaubt.
- **Schema und Abhängigkeiten:** keine Änderung, Schema 9 bleibt.
- **Oberfläche:** Startansicht ist `start`. Tests, die die Eingabe brauchen, rufen `enterComposer` aus `tests/enter-composer.mjs` auf.

Probeweise zusammengeführt, Konflikte dieses Branches gegenüber `main` allein:

| Branch | Zusätzlicher Konflikt durch N05 |
|---|---|
| `freebuff/j11c-backup`, `freebuff/j11d-skill-backup` | `core/main.ts`, nur zwei Importzeilen: `lstatSync` **und** `dirname` behalten |
| `freebuff/l07a-terminal`, `freebuff/j08-konflikte`, `codex/k12-werkzeuge` | keiner |

Das Update nutzt `saveProfile` und `verifyProfile` aus `core/backup.ts` und hat keine eigene Kopie. Mit J11c und J11d sichert es deshalb auch Austauschdaten und Skills.

Bei der Zusammenführung mit dem nächsten `main` zu erledigen:

- Hinweistext vor der Installation: Datenbank, eigene Skills und Austauschbestand nennen, weiter mit dem Hinweis „unverschlüsselt“.
- `tests/skill-library-ui.mjs`, `tests/letter-manage-ui.mjs` und `tests/backup-ui.mjs` bei Bedarf mit `enterComposer` beginnen lassen.
- Ist der Umbau von `core/processes.ts` durch Claude NEXUS 2 dann enthalten, beim Update `processes.busy` statt `processes.running` prüfen. Wer später integriert wird, passt das an.

## Sicherheit

Vorschlag für SECURITY.md, Abschnitt „N03 bis N05 · Updates und Veröffentlichung“:

**Netzwerk und Browser:** NEXUS fragt nur nach einem Klick auf **Nach Updates suchen** die öffentlichen Releases von `umutlocke/NEXUS` bei GitHub ab, ohne Zugangsdaten. **Auf GitHub öffnen** startet den Browser mit einer von drei festen Adressen. Die Oberfläche kann keine eigene Adresse übergeben.

**Prüfung vor der Installation:** Der Kanal `update-app` nimmt nur Aktion und Kanal an. NEXUS verlangt genau einen passenden Dateinamen, höchstens 512 MiB, die SHA-256 von GitHub und eine gültige Signatur desselben Herausgebers wie das laufende Programm. Eine unsignierte NEXUS-Version installiert deshalb nie etwas selbst. Nach dem Schließen prüft ein Hilfsprogramm das gesperrte Paket erneut.

**Zustimmung und Sicherung:** Vor der Installation fragt NEXUS nach und sichert die Datenbank unverschlüsselt im Profil unter `backups`. Mit J11c und J11d gehören auch Austauschdaten und Skills dazu. NEXUS löscht diese Sicherungen nicht selbst. Laufende Arbeit, Kopien und Terminals sperren Update und Neustart.

**Notstopp:** Er bleibt während Download, Rückfrage und Sicherung bedienbar, bricht das Update ab und entfernt das geladene Paket. Bis zum Aufheben ist auch die Suche nach Updates gesperrt.

**Release-Workflow:** Der Probelauf hat nur Leserechte und nutzt keine Schlüssel. Ein Entwurf verlangt `main`, die Variable `NEXUS_SIGNING_ENABLED` und eingerichtete Umgebungen. Nur der letzte Auftrag darf schreiben, und er veröffentlicht nichts.

**Offen vor der ersten Signierung:** `electron-builder` lädt das PowerShell-Modul `TrustedSigning` erst beim Signieren aus der PowerShell Gallery und legt nur eine Mindestversion fest. In diesem Schritt liegen die Azure-Zugangsdaten in der Umgebung. Vorher eine feste, geprüfte Modulversion installieren.

## Weitere Texte für zentrale Dokumente

- **ARCHITECTURE.md:** `core/update.ts` wählt ein Release aus, lädt es und übergibt es dem Installationsprogramm. `core/signer.ts` enthält die Regel für den Zertifikatswechsel, die auch `scripts/check-signed.cjs` nutzt. Den Ablauf mit Sperren, Sicherung und Notstopp steuert der Kanal `update-app` in `core/main.ts`. `scripts/nexus-signed.cjs` ist die getrennte Konfiguration für signierte Pakete. Dauerhafte Animationen gehören in eine eigene Ebene, sonst zeichnet das ganze Fenster langsamer.
- **FREEBUFF.md:** N03, N04 und N05 auf „teilweise“. Es fehlen bei N03 Zertifikate und die Abnahme echter Signaturen, bei N04 Umgebungen, Freigaben und der erste signierte Entwurf, bei N05 das Update zwischen zwei signierten Versionen und macOS.
- **ROADMAP.md:** N03a, N04a und N05a–c vorbereitet. Nächster Schritt ist die Entscheidung des Projektinhabers über Signierdienst und Apple-Zugang.
- **FREIGABEMATRIX.md:** „Signierung und Notarisierung“ bleibt P0 und offen. Ergänzen: Konfiguration vorbereitet, echte Signatur fehlt. „Dauerhafte Releases“ ergänzen: Probelauf bestanden, Entwurf fehlt.

## Tests

| Prüfung | Plattform | Ergebnis |
|---|---|---|
| `npm run build`, `npm test` | Windows lokal | 703 von 703 bestanden |
| [Release-Probelauf 53195033751](https://github.com/umutlocke/NEXUS/actions/runs/53195033751) zu 89138f9 | Windows x64, macOS Intel, macOS Apple Silicon | bestanden: Tests, Paketbau, Paketstart, echter Neustart, Prüfsummen |
| [Probelauf 53187118110](https://github.com/umutlocke/NEXUS/actions/runs/53187118110), [53191769838](https://github.com/umutlocke/NEXUS/actions/runs/53191769838) | alle drei | bestanden, frühere Stände |
| [Probelauf 53187414137](https://github.com/umutlocke/NEXUS/actions/runs/53187414137) | Apple Silicon | abgebrochen, bevor er lief. Windows und Intel bestanden |
| 35 Oberflächentests (`tests/*-ui.mjs`), dazu `smoke`, `beta-run`, `ram` | Windows lokal, 89138f9 | bestanden |
| `test:load`, `tests/ram-checks.mjs` | Windows lokal | bestanden |
| `package:win`, `tests/package.mjs`, `tests/restart-package.mjs` | Windows, gebautes Paket | bestanden |
| `tests/update-package.mjs` | Windows, gebautes Paket | bestanden, beide Kanäle ohne Veröffentlichung |
| `tests/upgrade-faults.mjs` mit gebautem Programm | Windows | bestanden |
| `scripts/check-signed.cjs` mit unsigniertem Paket | Windows | wie erwartet abgelehnt |
| `tests/release-plan.mjs` | Windows | 2 von 2 bestanden |
| `tests/codex-store-ui.mjs`, Upgrade-Matrix mit alten Programmversionen | | nicht ausgeführt |

Ein Zwischenlauf fand den Fehler mit `PSMODULEPATH`. Einmal lag ein Git-Test von J07 unter paralleler Last mit 5,15 s über dem Limit von 5 s, einzeln und im ganzen Lauf bestand er danach. Im Probelauf entstanden weder Tag noch Release, nichts wurde signiert.

## Offen

- Update zwischen zwei **echt signierten** Versionen und Zertifikatswechsel mit echten Microsoft-Zertifikaten. Ohne Zertifikat nicht prüfbar.
- Apple-Signierung, Notarisierung und Gatekeeper auf beiden Mac-Architekturen.
- Bedienung der Startseite auf einem echten Mac. Auf GitHub sind dort Paketstart und Neustart geprüft.
- Scheitert die Installation nach dem Schließen, zeigt NEXUS eine Meldung. Der Rückweg ist dann eine Neuinstallation von Hand, die Sicherung ist geprüft wiederherstellbar.
- Direktes Update unter macOS, siehe [Konzept](../planung/MACOS-UPDATES.md).

## Übergaben

An **Claude NEXUS 1**:

1. Vereinbarte Reihenfolge: J11c, J11d, L07a, lokale Modelle, dann dieser Branch. Er vergibt keine Schemanummer. Claude NEXUS 1 führt `main` und diesen Branch zusammen und prüft erneut. Die Punkte unter „Gemeinsame Änderungen“ dabei erledigen. `tests/upgrade-faults.mjs` und `tests/beta-upgrade.mjs` mitprüfen. `claude/n04-release-probe` nicht übernehmen.
2. Texte aus diesem Dokument in die zentralen Dateien übertragen.
3. Danach unter **Actions → NEXUS Release → Run workflow** einmal `probe` mit `v0.9.0-beta.7` starten. Damit ist auch der Start von Hand geprüft. Die Variable `NEXUS_SIGNING_ENABLED` nicht setzen.
4. Der Probelauf hat auf GitHub die leere Umgebung `nexus-probe` angelegt. Sie enthält keine Geheimnisse und wird weiter gebraucht.

An **Claude NEXUS 2**: `tests/emergency-ui.mjs` schlug einmal mit „Früherer Prozess läuft weiter“ fehl, während parallel Messungen liefen. Einzeln bestand der Test dreimal. Ob nur die Last oder die Prozessbeendigung der Grund war, ist nicht geklärt.
