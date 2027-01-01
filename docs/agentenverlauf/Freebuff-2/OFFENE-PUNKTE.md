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

## O1 · Vollständiger J08-Stand nicht per Git auf GitHub

Der aktuelle J08-Stand liegt als Merge-Commit [[Git-Verlauf/3685adebc3a3]] (Eltern: [[Git-Verlauf/1b2f06a08466]] und `e95676f25749`) in der lokalen Arbeitskopie; der ursprüngliche Stand ist [[Git-Verlauf/ee4e4b1be2a4]]. Ein direkter `git push` ist ohne Zugangsdaten weiter nicht möglich. Auf GitHub trägt der Branch `freebuff/j08-konflikte` (Stand `cf03828e5dd3`, Parent `d297d62de04e`) jetzt **8 der 10 Quelldateien direkt** im Baum; `core/git.ts` (66.233 B) und `tests/git.test.ts` (71.017 B) wurden von der GitHub-Integration wegen der Nutzlastgrenze abgewiesen und bleiben nur in der Patchbeilage. `j08-main.patch` hat SHA-256 `f9d42467cc1182036d96917dfe1cbc9f274c4dee60f6c1b8a2b25f73c574ad50`.

**Nächster Schritt:** Für die fehlenden zwei Dateien die Anleitung in [[Anhang/README]] befolgen: `j08-main.patch*` auf `1b2f06a08466` anwenden, Quellbaum `859af091f5ab5132c615ddc85e9148b4bf16370e` und Blob-IDs `0aa9d3f2…`/`56235807…` prüfen, die beiden Dateien übernehmen und anschließend integrieren.

## O2 · Oberflächentest ausstehend

`tests/project-ui.mjs` wurde um den J08-Ablauf erweitert (Text-, Lösch- und Binärkonflikt sowie `resolve` im Read-only-Gate), konnte in der Cloud aber nicht ausgeführt werden. Fehlende Electron-Systembibliotheken und fehlendes Xvfb/DISPLAY.

**Nächster Schritt:** Auf Windows oder macOS ausführen und Ergebnis in [UMSETZUNG.md](../../entwicklung/UMSETZUNG.md) und [HANDOVER.md](../../entwicklung/HANDOVER.md) nachtragen.

## O3 · Integration nach `main` offen

`main` steht auf [[Git-Verlauf/1b2f06a08466]] (Integration vom 29.12.2026). Der J08-Branch enthält diesen Stand jetzt per Merge; [[J07]], M06 und die übrigen main-Änderungen sind erhalten. Die Konflikte sind aufgelöst, Build und Unit-Tests bestanden. Eine Integration nach `main` hat nicht stattgefunden.

**Nächster Schritt:** Integrationsverantwortliche prüfen [[Git-Verlauf/3685adebc3a3]] bzw. die Patchbeilage, führen die Oberflächentests aus und integrieren per Merge-Commit.

## O4 · Kein Pull Request, keine Integration

Es wurde kein Pull Request geöffnet und nichts nach `main` gepusht oder zusammengeführt. Der Branch bleibt bis zur Entscheidung der Verantwortlichen bestehen. Der GitHub-Branch trägt Dokumentation, Patchbeilage und 8 von 10 Quelldateien; dies wird in [docs/uebergaben/J08.md](../../uebergaben/J08.md) offen benannt.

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

## O11 · Offene Punkte aus der Skills-Integrationsprüfung (01.01.2027)

- **K05-Anbieter `compatible`:** In `freebuff/k11-skill-auswahl` fehlt `compatible` in den Anbieterlisten. Auf aktuellem `main` schlägt `tsc` in drei Dateien fehl. In der lokalen Probe behoben; der Originalbranch bleibt unverändert. Bei Integration übernehmen.
- **J11 unvollständig auf dem Branch:** J11b-Verdrahtung und Tests liegen nur in `j11b-code.patch.gz.b64.part0/1` (SHA-256 `38589d55…`). Der Branch baut allein nicht; der Patch kollidiert mit aktuellem `main` in `core/main.ts`, `shared/api.ts`, `ui/skills.tsx` und `ui/workspace.tsx`. Vor der Integration wiederherstellen oder aktualisieren.
- **Eigene Skills im Austausch:** Die J11-Verdrahtung liest nur den gebündelten Katalog; eigene K10-Skills erscheinen nicht im Austauschinventar. Bei Integration an `SkillLibrary` anbinden oder bewusst begrenzen.
- **Sicherung:** `core/backup.ts` erfasst weder Skill-Dateien/Verlauf/`skill-state.json` noch `exchange-state.json`. Vor Freigabe ergänzen.
- **Projektkontext und Modellwahl:** K11 nimmt Projektkontext an, das Aufgabenformular liefert ihn nicht; `modelRequirements` bleibt ohne zentrale Modellfähigkeitsliste (K08/K09/K13).
- **Oberfläche:** Kombination nur gebaut und typgeprüft, nicht in Electron/visuell geprüft.

Details und Matrix: [docs/uebergaben/SKILLS-INTEGRATION.md](../../uebergaben/SKILLS-INTEGRATION.md).
