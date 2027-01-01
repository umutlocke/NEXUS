---
typ: offene-punkte
agent: Freebuff-2
hauptchat: "[[NEXUS 1]]"
aufgabe: "[[J08]] · [[J10]] · [[J11C-BACKUP]] · [[J11D-SKILL-BACKUP]]"
erstellt: 2026-12-29
aktualisiert: 2027-01-01
tags:
  - nexus
  - agentenverlauf
  - freebuff-2
  - offen
  - j10
  - j11c
  - j11d
---

# Offene Punkte

## O1 · J08 vollständig auf GitHub; `KOORDINATION.md` auf main veraltet (01.01.2027)

Der vollständige J08-Stand liegt auf dem Branch `freebuff/j08-konflikte`: Branchspitze `1ebc57a7fdc764cc65c48dbca4fda65f37628a9c`, Code-Merge `8d9ee40a37374c5e41f316f10a1a64c43c9d40ed` (Tree `5d5432a1096b612a6017c7dc3f85ceee76b6987f`), Doku-Baum `b10803fc3068225a481b1a23313b85e3a3404bdd`. Alle **10 J08-Quelldateien** liegen direkt im Baum, darunter `core/git.ts` (Blob `0aa9d3f29117f4ee5c41649dcc77cfe4e4a12713`, 49.129 B) und `tests/git.test.ts` (Blob `b68cefa7b0fe821b9458dcaaaec846d4dc95cd58`, 71.952 B, 46 Tests mit Abbruchtest). `npx vitest run tests/git.test.ts` = **46/46 bestanden**. Die frühere Patchbeilage bleibt als Sicherung in [[Anhang/README]] erhalten. `main` steht auf `202e7b229778a3cb1c42a94b860448caa0e27a74` (PR #17, L05b); die dortige `KOORDINATION.md` nennt J08 noch veraltet als „wartet auf zwei fehlende Dateien“.

**Nächster Schritt:** Claude NEXUS 1 pflegt `KOORDINATION.md` auf `main` und integriert den vollständigen J08-Branch; Freebuff 2 ändert keine zentralen Dokumente.

## O2 · Oberflächentest ausstehend

`tests/project-ui.mjs` wurde um den J08-Ablauf erweitert (Text-, Lösch- und Binärkonflikt sowie `resolve` im Read-only-Gate), konnte in der Cloud aber nicht ausgeführt werden. Fehlende Electron-Systembibliotheken und fehlendes Xvfb/DISPLAY.

**Nächster Schritt:** Auf Windows oder macOS ausführen und Ergebnis in [UMSETZUNG.md](../../entwicklung/UMSETZUNG.md) und [HANDOVER.md](../../entwicklung/HANDOVER.md) nachtragen.

## O3 · Integration nach `main` offen

`main` steht auf [[Git-Verlauf/1b2f06a08466]] (Integration vom 29.12.2026). Der J08-Branch enthält diesen Stand jetzt per Merge; [[J07]], M06 und die übrigen main-Änderungen sind erhalten. Die Konflikte sind aufgelöst, Build und Unit-Tests bestanden. Eine Integration nach `main` hat nicht stattgefunden.

**Nächster Schritt:** Integrationsverantwortliche prüfen [[Git-Verlauf/3685adebc3a3]] bzw. die Patchbeilage, führen die Oberflächentests aus und integrieren per Merge-Commit.

## O4 · Kein Pull Request, keine Integration

Es wurde kein Pull Request geöffnet und nichts nach `main` gepusht oder zusammengeführt. Der Branch bleibt bis zur Entscheidung der Verantwortlichen bestehen. Der GitHub-Branch trägt alle 10 Quelldateien, Dokumentation und Patchbeilage; dies ist in [docs/uebergaben/J08.md](../../uebergaben/J08.md) belegt.

## O5 · Grenzen der J08-Umsetzung

- Auflösung nur bis 256 KiB je Datei; größere Fassungen werden gekürzt gekennzeichnet und sind nicht auflösbar.
- Keine Symlink- oder Sonderdateikonflikte.
- Kein Fortsetzen von Merge oder Rebase; der Nutzer setzt extern fort oder bricht ab.
- Keine automatische Seitenwahl; bewusst nur manuelle Auflösung.

## O6 · Fehlende Kontextangaben

- Der genaue Fork-Zeitpunkt und die Modellversion von Freebuff-2 sind im sichtbaren Verlauf nicht dokumentiert.
- Die Chatnummer 2 ist aus dem Hauptchat NEXUS 1 und der ersten eigenen Abzweigung abgeleitet; eine ausdrückliche Nummerierung durch den Nutzer liegt nicht vor.
- Der offizielle Chat-Export von Freebuff konnte nicht geprüft werden, weil die Websuche in dieser Umgebung nicht erreichbar war und kein Exportwerkzeug bereitstand. Die Rekonstruktion [[NEXUS-2]] ist deshalb kein Rohprotokoll.

## O7 · Dokumentation auf GitHub

Der Dokumentationsstand wird über die eigenen Aufgabenbranches `freebuff/j08-konflikte` und `freebuff/j10-projektmanifest` gesichert. Die vorhandene Obsidian-Synchronisierung von Codex wird nicht verändert; es wurde kein weiterer Dienst installiert. Die tatsächliche Übernahme in den Vault hängt von der bestehenden Synchronisierung ab.

## O8 · J10-Oberflächentests ausstehend

`tests/manifest.test.ts` deckt Format, Export, Import, Duplikate und Feindfälle ab. `tests/manifest-ui.mjs` ist geschrieben und mit `node --check` geprüft, konnte in der Linux-Cloud aber nicht ausgeführt werden; ebenso `tests/project-ui.mjs` und `tests/hostile-ui.mjs`.

**Nächster Schritt:** Auf Windows oder macOS ausführen und die Ergebnisse in [docs/uebergaben/J10.md](../../uebergaben/J10.md) und [UMSETZUNG.md](../../entwicklung/UMSETZUNG.md) nachtragen.

## O9 · J10-Integration und J09-Abstimmung offen

J10 ist auf `freebuff/j10-projektmanifest` umgesetzt (Implementierung [[Git-Verlauf/b486487]], Dokumentation im Folgecommit). Auf GitHub trägt der Branch seit 30.12.2026 **alle 11 Quelldateien direkt** (Commit `25ee865a2e44a2c7d1bc46a25f97a2138371dbca`, Tree `2cf2f2fc…`); Patchbeilagen und `J10-SICHERUNG.md` bleiben als Sicherung. Ein direkter `git push` ist ohne Zugangsdaten weiter blockiert. `core/projects.ts` und `ui/workspace.tsx` wurden additiv geändert; der J09-Branch `freebuff/j09-worktrees` stand zum Zeitpunkt auf [[Git-Verlauf/1b2f06a08466]]. Eine ausdrückliche Antwort von J09 zur gemeinsamen Nutzung liegt nicht vor. Kein Pull Request, keine Integration nach `main`.

**Nächster Schritt:** J09-Abstimmung einholen, Oberflächentests nachholen und die 11 Dateien aus dem GitHub-Branch per Pull Request integrieren.

## O10 · Grenzen des J10-Formats

Das Manifest enthält Kennung, Name und relative Pfadliste, aber keine Dateiinhalte und keine Rechte. Fehlende oder zusätzliche Dateien werden beim Import nur angezeigt, nicht kopiert oder gelöscht. J11 baut auf dem Format auf; Erweiterungen müssen strenge Prüfung und Ausschluss von Geheimnissen, Konten, absoluten Pfaden und Rechten erhalten.

## O12 · Offene Punkte aus J11b-Recovery (01.01.2027, mit J11c fortgeschrieben)

- **Sicherung `exchange-state.json` (erledigt in J11c Schritt 1):** Branch `freebuff/j11c-backup` (Code-Tree `3b975ed3…`, Remote-Commit `35266bf…`) sichert und wiederherstellt `exchange-state.json` nach der Abstimmung in [BETA-UPGRADE.md](../../uebergaben/BETA-UPGRADE.md): Manifest Format 2 mit fester Dateiliste, Format 1 bleibt lesbar, Schema- und Schlüsselprüfung vor dem Schreiben, Schutz vor inkonsistenten Zuständen. Siehe [[J11C-BACKUP]] und [docs/uebergaben/J11C-BACKUP.md](../../uebergaben/J11C-BACKUP.md). Noch offen: Bestätigung der Kennungsentscheidung (bleibt erhalten) durch NEXUS 1/2; Eintrag in `KOORDINATION.md`; Integration nach `main`.
- **Skill-Dateien (J11d umgesetzt auf `freebuff/j11d-skill-backup`):** `skill-state.json`, `skills/`, `skill-archive/` und `skill-history/` werden mit der erweiterten Format-2-Liste gesichert und wiederhergestellt; Format 1 bleibt lesbar. Build bestanden; Standardlauf `npm test` ohne Zeitlimit-Erhöhung 70 Dateien, 687 bestanden, 3 übersprungen. Bestätigung der Grenzen und Integration nach J11c stehen aus. Siehe [[J11D-SKILL-BACKUP]], [docs/uebergaben/J11D-SKILL-BACKUP.md](../../uebergaben/J11D-SKILL-BACKUP.md).
- **Fehlende Beilage `j11a-nachweis.patch*`:** In `J11-SICHERUNG.md` genannt (SHA-256 `132e35d4…`), auf GitHub in keinem Ref vorhanden. Die Tests wurden aus der ursprünglichen Freebuff-2-Arbeitskopie wiederhergestellt und über Blob-IDs (`59f79d0e…`, `925c228b…`) belegt.
- **K10-Katalogerwartung:** `tests/exchange-safety.test.ts` erwartet jetzt die neun gebündelten Skills. Bei neuen gebündelten Skills die Liste im Test nachziehen.
- **Eigene Skills im Austausch:** Die J11-Verdrahtung liest den Katalog über `catalog(skillRoot)`. Eigene K10-Skills und importierte Fassungen erscheinen nicht im Austauschinventar. Bei Integration an `SkillLibrary` anbinden oder die Grenze freigeben.
- **Oberfläche:** Branch nur gebaut und typgeprüft, nicht in Electron/visuell geprüft.

## O14 · Offene Punkte aus J11d-Skill-Backup (01.01.2027, Umsetzung abgeschlossen)

- **Bestätigung NEXUS 1 und 2:** Format-2-Erweiterung um Skill-Dateien über dieselbe feste `files`-Liste, Pfadregeln und Grenzen (5 MiB Austausch, 64 KiB Zustand, 8192 B Skill, 16 KiB Verlauf, 100 Profil-Skills, 20 Verlauf je Skill, 2102 Dateien, 32 MiB gesamt). Alte J11c-Stände lehnen erweiterte Format-2-Sicherungen als ungültiges Manifest ab. Gemeinsame Dateien wurden nicht geändert.
- **Kennung auf zweitem Rechner:** Entscheidung aus J11c (bleibt erhalten) wird unverändert übernommen und nicht eigenmächtig geändert; Bestätigung durch NEXUS 1/2 bleibt offen.
- **Windows-Junctions und Windows-Dateisperre:** in der Linux-Cloud nicht prüfbar; auf Windows nachholen; geprüft wurden Linux-Symlinks, Hardlinks und `chmod 000`.
- **Electron-Sichtprüfung:** Sicherung/Wiederherstellung über die Oberfläche nicht in Electron ausgeführt und Oberfläche nicht visuell angesehen; abgedeckt über `core/backup.ts` und Tests.
- **Sehr große Profile:** Seitendaten über 32 MiB oder mehr als 100 Profil-Skills werden abgewiesen und müssen zuerst bereinigt werden.
- **Integration:** Umsetzung, Tests und Matrix liegen auf `freebuff/j11d-skill-backup`; nach Bestätigung mit J11c zusammenführen und Format-2-Kompatibilität erneut prüfen. Kein Merge nach `main`, kein Force-Push.
- **N05b-Teilaufgabe 1:** Abgeschlossen mit `tests/backup-skills-edge.test.ts` (21 Tests): verschachtelte Pfade/Umlaute, Dateilisten- und SHA-256-Vergleich, leere geschützte Dateien und unzulässige Manifestpfade; Build bestanden, Standardlauf 71 Dateien, 708 bestanden, 3 übersprungen. Keine neuen offenen Punkte, keine Änderung an Format oder Abstimmung mit Claude NEXUS 2.
- **N05b-Teilaufgabe 2:** Abgeschlossen mit `tests/backup-skills-robust.test.ts` (20 Tests) und `tests/backup-skills-space.test.ts` (4 Tests): fehlerhafte Archive, Links in Quelle und Sicherung, Abbruch im isolierten Ziel mit unveränderten Bestandsdaten und Archivänderung während der Sicherung. Build bestanden, Standardlauf 72 Dateien, 729 bestanden, 3 übersprungen. Bestätigung der Grenzen durch Claude NEXUS 2 bleibt offen; `core/backup.ts` und Format unverändert.
- **Beta-8-Prüfung (01.01.2027):** Abgeschlossen mit `tests/backup-profile-states.test.ts` (5 Tests): mehrere Projekt-/Profilzustände (Projekte mit Umlauten/Leerzeichen, Rechteausnahmen, Team, Notizen, Projekt-Skill), fehlende/verschobene Projektordner sowie unvollständige/beschädigte Sicherungen mit Seitendateien und bestehendem Ziel. Build bestanden; gezielt 7 Backup-Dateien 131/131; Standardlauf 73 Dateien, 734 bestanden, 3 übersprungen. J08 separat geprüft (46/46); keine Änderung an `core/backup.ts` oder Format.

## O13 · Offene Punkte aus J11c-Backup (01.01.2027)

- **Kennung auf zweitem Rechner:** Freebuff 2 hat entschieden, dass die Installationskennung beim Wiederherstellen erhalten bleibt (Kopie desselben Profils; Herkunft und Duplikaterkennung bleiben gültig). Bestätigung durch Claude NEXUS 1 und 2 steht aus. Falls eine neue Kennung gewünscht ist, eigener Auftrag mit Änderung an `ExchangeStore`/`restoreProfile` und neuen Tests.
- **`KOORDINATION.md` auf `main`:** Dort fehlt der Eintrag zu `exchange-state.json`; Etappe 6 nennt noch „J11b liegt nur als Patch vor“. Gemeinsame Datei wurde nicht geändert. NEXUS 1 bitten, den Stand nachzutragen.
- **Windows-Sperrtests:** Der Sperrtest für `exchange-state.json` nutzt auf Linux `chmod 000` (EACCES). Eine echte Windows-Dateisperre ist hier nicht prüfbar; auf Windows ausführen.
- **Electron-Sichtprüfung:** Sicherung/Wiederherstellung über die Oberfläche wurde nicht in Electron ausgeführt; abgedeckt über `core/backup.ts` und Tests.
- **Grenze der Prüfsumme:** Eine vollständig neu versiegelte Sicherung (Datenbank und Manifest neu berechnet) ist ohne Signatur nicht von einer gültigen Sicherung unterscheidbar.
