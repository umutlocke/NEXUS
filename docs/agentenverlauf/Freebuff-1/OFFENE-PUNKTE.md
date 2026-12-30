---
typ: offene-punkte
agent: Freebuff-1
plattform: Freebuff
zeitraum_start: 2026-12-27
zeitraum_ende: 2026-12-29
erstellt: 2026-12-29
aktualisiert: 2026-12-29
quellen:
  - "Chatverlauf Freebuff-1"
  - "docs/ki-agenten/FREEBUFF.md, docs/ki-agenten/KOORDINATION.md"
  - "docs/reviews/INTEGRATION-2026-12-29.md, docs/entwicklung/HANDOVER.md"
tags:
  - nexus
  - agentenverlauf
  - freebuff-1
  - offene-punkte
---
# Offene Punkte · Freebuff-1

Der verbindliche Status steht in [FREEBUFF.md](../../ki-agenten/FREEBUFF.md). Diese Seite sammelt offene Punkte, Grenzen und Wissenslücken aus Sicht von Freebuff-1.

## Aus meinen Aufgaben

### OP-01 · R7 bleibt teilweise

- **Stand:** R1 bis R6 sind fertig. R7 ist im Code umgesetzt und unter Linux (fünfmal) sowie unter Windows (sieben von sieben Läufen, festgehalten in [21de97c6ae91](https://github.com/umutlocke/NEXUS/commit/21de97c6ae91787c245f12899467fd830fb31455) · [[Git-Verlauf/21de97c6ae91]]) bestanden.
- **Offen:** Die geforderte Mehrfachprüfung unter macOS. Der Paketlauf zu b1f76a6 bestand R7 je einmal auf macOS arm64 und x64; das ist keine Wiederholungsserie. In der Linux-Umgebung war macOS nicht verfügbar.
- **Nächster Schritt:** Siehe [[Uebergaben/2026-12-29-R7-macOS]]. Danach Status in `FREEBUFF.md` durch den Integrationsverantwortlichen anpassen lassen.

### OP-02 · J07 ist fertig, aber mit bewussten Grenzen

- Kein erzwungener Push, keine Konfliktlösung, keine Remote-Branchliste, kein Prune und keine Tags.
- Der Remote-Tracking-Stand wird lokal gelesen; die endgültige Prüfung erfolgt nach dem Push über `ls-remote --refs`.
- Getestet wurde nur mit einem lokalen Bare-Repository; ein Push zu einem echten Git-Server war nicht Teil der Tests. Zulässig sind HTTPS, SSH und lokale Pfade.
- Nur die Sitzungsfreigabe **Bearbeiten erlauben** erlaubt Push; während Klon oder aktivem Agentenauftrag bleibt Push gesperrt.
- Die Integration mit M06 (0e35539) hat die Schutzlücken geschlossen; der Branch `freebuff/j07-push` steht unverändert auf 97caa6b.

### OP-03 · Sichtprüfung der Oberfläche durch mich

- J02 bis J05 wurden über Electron-Tests unter Xvfb geprüft (Explorer, Rechte, CRLF, Vorschau, Speichern, Rücknahme, Konflikt, Anlage, Vormerken, Commit, Branches, Abrufen, Fast-forward, Push, Klonen). Eine visuelle Sichtprüfung der Git-Ansicht im echten Fenster durch mich fand nicht statt.
- Später meldete der Integrationsbericht 23 von 23 Oberflächenläufen unter Windows, darunter Projekte mit Push. Das ist nicht meine eigene Beobachtung.

## Durch Integration und andere Beteiligte

### OP-04 · J08 ist nicht veröffentlicht

- Laut [Integrationsbericht](../../reviews/INTEGRATION-2026-12-29.md) gibt es auf GitHub weder Branch noch Commit zu J08 und auch lokal keine Spur. J08 hat keinen Agenten. Die Verantwortlichen müssen klären, wo die Arbeit liegt; J08 gehört nicht zu Freebuff-1.

### OP-05 · J09 bis J15 sind offen

- J09 ist laut [KOORDINATION.md](../../ki-agenten/KOORDINATION.md) Freebuff 1 auf Branch `freebuff/j09-worktrees` zugeordnet; J10 Freebuff 2 auf `freebuff/j10-projektmanifest`. Kein Agent beginnt ohne Freigabe eines Entwicklers. In diesem Chat wurde weder J09 noch J10 begonnen.
- Für J09 ist eine bewusste Sperre aus M06 zu beachten: `repository` und `requireOwnData` lehnen Git-Daten außerhalb des Projektordners ab; `git worktree` arbeitet genau so. Dazu kommt der J09a-Entwurf vor jeder Umsetzung.

### OP-06 · macOS arm64 im Integrationslauf nicht geprüft

- GitHub Actions stellte für macOS arm64 zweimal keinen Rechner bereit. Windows x64 und macOS x64 bestanden; die Übernahme ohne macOS arm64 hat ein Entwickler ausdrücklich freigegeben. Die Plattform bleibt vor einer Veröffentlichung offen.

### OP-07 · Stabilität unter Last und Git LFS

- Git-Tests müssen unter 5 Sekunden je Test bleiben; bei extremer Last wurden abgebrochene Tests beobachtet. Kein pauschal höheres Zeitlimit. Die Testvorbereitung verwendet `remoteFixture()` in `tests/clone.test.ts` sowie `init()`/`branched()` in `tests/git.test.ts`.
- Projekte mit eigenen Git-Filtern (z. B. Git LFS) sind für Schreibzugriffe gesperrt. Eine Freigabe je Projekt ist eine Entscheidung der Entwickler.

### OP-08 · Obsidian und Chatarchiv

- Der Branch `codex/obsidian-chats` (6d0fdfb) lag zum Abrufzeitpunkt nach dem Merge von Pull Request #2 und war nicht in `main`. Die lokale Chatarchivierung ist daher nicht Teil dieser Dokumentation.
- OB02 ist teilweise umgesetzt, OB03 bis OB09 sind geplant und keinem Agenten zugewiesen. Die automatische Vault-Synchronisierung ist unter Windows eingerichtet; macOS und Mehrrechner-Abgleich bleiben offen.
- Für die lokale Chatarchivierung müssen bereinigte Freebuff-Exporte als `NEXUS-1.md` (oder `NEXUS-2.txt`) im Ordner `Dokumente/NEXUS Freebuff Import` abgelegt werden. Ob dieser Import auf dem Rechner des Benutzers läuft, ist nicht geprüft.

## Dokumentation

### OP-09 · Diese Ablage muss noch integriert werden

- Branch `freebuff/agentenverlauf`, angelegt auf `main` 1b2f06a. Die Dokumentation ist nicht auf `main` und nicht in `FREEBUFF.md` verlinkt; zentrale Dokumente ändert nur der Integrationsverantwortliche.
- Nächster Schritt: Pull Request oder Übergabe an den Integrationsverantwortlichen; danach entscheiden, ob `docs/README.md` einen Verweis auf `docs/agentenverlauf/` erhält.

### OP-10 · Fehlende historische Informationen

- **Vor dem 27.12.2026:** Kein Chatverlauf in dieser Sitzung; die Chronik vor diesem Datum beruht auf Repository-Dokumenten ([CHANGELOG-ARCHIV.md](../../entwicklung/CHANGELOG-ARCHIV.md), [CHANGELOG.md](../../../CHANGELOG.md)).
- **Kontextkomprimierung:** Große Teile der Sitzung vom 27. bis 29.12.2026 wurden verdichtet. Wiederhergestellt wurden die sichtbaren Benutzernachrichten, die Endberichte der Aufgaben und ausgewählte Statusmeldungen über die Chat-Suche. Nicht mehr verfügbar sind die vollständigen Zwischenschritte, Werkzeugausgaben und Formulierungen vieler Assistentenmeldungen, besonders während der mehrfachen J07-Synchronisierung.
- **Fork-Chats:** Im verfügbaren Verlauf gibt es keinen Nachweis über von diesem Hauptchat erzeugte Fork-Chats oder deren Zuständigkeiten; siehe [[FORKS]].
- **`NEXUS-1.md`:** Eine Rekonstruktion, kein offizieller Export. Lücken sind in der Datei selbst gekennzeichnet; sie liegt nur separat im Arbeitsordner und nicht auf GitHub.

## Wissens- und Arbeitslücken, die keine Kennung haben

- Die lokale Branch- und Commit-Sicht dieser Sitzung vor dem Wechsel auf `freebuff/agentenverlauf` basierte auf einem Cloud-Snapshot (`d7c033f`); die eigentliche Integrationsquelle ist GitHub. Der lokale Branch `freebuff/j07-push` bleibt als Snapshot erhalten; maßgeblich ist der GitHub-Stand 97caa6b.
- Die temporären Upload-Workflows aus J01 bis J05 sind aus der Historie entfernt; `545d10a` bleibt als vorbereitender Doku-Commit in der Historie.
- R7 bleibt bis zur macOS-Prüfung `teilweise`; eine Statusänderung erfolgt nur durch den Integrationsverantwortlichen.
