---
typ: offene-punkte
agent: Freebuff-2
hauptchat: "[[NEXUS 1]]"
aufgabe: "[[J08]] · [[J10]]"
erstellt: 2026-12-29
aktualisiert: 2027-01-01
tags:
  - nexus
  - agentenverlauf
  - freebuff-2
  - offen
  - j10
---

# Offene Punkte

## O1 · Vollständiger J08-Stand auf GitHub (erledigt 01.01.2027)

Der Branch `freebuff/j08-konflikte` trägt jetzt den vollständigen Merge-Stand `8d9ee40a37374c5e41f316f10a1a64c43c9d40ed` (Baum `5d5432a1096b612a6017c7dc3f85ceee76b6987f`, Eltern `71d5f9466d996f3c8fd802a7585edaa3ded9d27b` und `1b2f06a08466`). Alle 10 J08-Quelldateien einschließlich `core/git.ts` (Blob `0aa9d3f2…`, 66.233 B) und `tests/git.test.ts` (Blob `b68cefa7…`, 71.952 B, 46 Tests) liegen direkt im Baum; der temporäre Workflow-Helfer wurde entfernt. Die Patchbeilage bleibt als Sicherung erhalten. Details in [[Uebergaben/2027-01-01-j08-n05b]] und [[Anhang/README]].

## O2 · Oberflächentest ausstehend

`tests/project-ui.mjs` wurde um den J08-Ablauf erweitert (Text-, Lösch- und Binärkonflikt sowie `resolve` im Read-only-Gate), konnte in der Cloud aber nicht ausgeführt werden. Fehlende Electron-Systembibliotheken und fehlendes Xvfb/DISPLAY.

**Nächster Schritt:** Auf Windows oder macOS ausführen und Ergebnis in [UMSETZUNG.md](../../entwicklung/UMSETZUNG.md) und [HANDOVER.md](../../entwicklung/HANDOVER.md) nachtragen.

## O3 · Integration nach `main` offen

`main` steht auf [[Git-Verlauf/1b2f06a08466]] (Integration vom 29.12.2026). Der J08-Branch enthält diesen Stand jetzt per Merge; [[J07]], M06 und die übrigen main-Änderungen sind erhalten. Die Konflikte sind aufgelöst, Build und Unit-Tests bestanden. Eine Integration nach `main` hat nicht stattgefunden.

**Nächster Schritt:** Integrationsverantwortliche prüfen den Branchstand `8d9ee40a3737` auf `freebuff/j08-konflikte`, führen die Oberflächentests aus und integrieren per Merge-Commit.

## O4 · Kein Pull Request, keine Integration

Es wurde kein Pull Request geöffnet und nichts nach `main` gepusht oder zusammengeführt. Der Branch bleibt bis zur Entscheidung der Verantwortlichen bestehen. Der GitHub-Branch trägt Dokumentation, Patchbeilage und alle 10 Quelldateien; dies wird in [docs/uebergaben/J08.md](../../uebergaben/J08.md) offen benannt.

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
