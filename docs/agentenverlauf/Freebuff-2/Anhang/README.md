---
typ: anhang
agent: Freebuff-2
aufgabe: "[[J08]]"
erstellt: 2026-12-29
tags:
  - nexus
  - agentenverlauf
  - freebuff-2
  - patch
---

# Anhang · J08-Patchbeilage

`j08-konflikte.patch.gz.b64.part1` bis `.part4` enthalten zusammen den vollständigen J08-Commit [[Git-Verlauf/ee4e4b1be2a4]] als `git format-patch` gegen den Basiscommit [[Git-Verlauf/a18dc69f91e5]], gzip-komprimiert und Base64-kodiert. Die Aufteilung in vier Teile war für den Upload über die GitHub-Integration nötig; aneinandergehängt ergeben sie die ursprüngliche Beilagendatei.

## Warum als Beilage?

Der Branch `freebuff/j08-konflikte` wurde in der Freebuff-Cloud erstellt. Ein direkter Git-Push war ohne Zugangsdaten nicht möglich. Über die GitHub-Integration wurden Dokumentation und diese Patchbeilage auf den Branch gebracht; der vollständige Commit bleibt in der lokalen Arbeitskopie. Der Patch überträgt den Arbeitsstand verlustfrei und ist unabhängig von der lokalen Kopie prüfbar.

## Prüfsummen

- Patch (`j08-konflikte.patch`): `b10980077e47c61cf904d5ed7a1a6166821251261420349aca7679ab24583ef3`
- Beilagendatei (`j08-konflikte.patch.gz.b64`, aneinandergehängt): `b6226e953d592302d6020e20bdc86b24c06cbe038d5a738c733c830f0f0e064c`

## Wiederherstellung

```sh
# 1. Auf den Basiscommit wechseln
git switch -c j08-pruefung a18dc69f91e56acdedeb6c31cc610fbdddc1ccd4

# 2. Teile zusammenfügen und dekodieren (Linux/macOS; unter Windows z. B. mit Git Bash)
cat j08-konflikte.patch.gz.b64.part* | base64 -d | gzip -d > j08-konflikte.patch
# Gegenprobe: sha256sum j08-konflikte.patch muss die oben genannte Summe ergeben

# 3. Patch übernehmen und Index aktualisieren
git apply j08-konflikte.patch
git add -A

# 4. Ergebnis prüfen
git write-tree
# Erwartet: 32b487af376a99746dbfe799b9347876f5543187
```

`git apply` ändert nur den Arbeitsbaum; `git add -A` ist für die Baumprüfung nötig. Alternativ kann der Patch mit `git am j08-konflikte.patch` als Commit übernommen werden – dabei können Committer-Datum und Commit-ID abweichen; der Baum bleibt `32b487af376a99746dbfe799b9347876f5543187`.

## Zweite Beilage · Übertragung auf `main` 1b2f06a

`j08-main.patch.gz.b64.part1` bis `.part3` enthalten zusammen den Patch der J08-Änderungen gegenüber [[Git-Verlauf/1b2f06a08466]] (Quelldateien in `core/`, `shared/`, `tests/`, `ui/`). Er stellt den Code-Stand von [[Git-Verlauf/3685adebc3a3]] her; die Dokumentation liegt direkt auf dem Branch.

- Patch (`j08-main.patch`): `f9d42467cc1182036d96917dfe1cbc9f274c4dee60f6c1b8a2b25f73c574ad50`
- Beilagendatei (`j08-main.patch.gz.b64`, aneinandergehängt): `c9cb88b32c059ab2ed98a93fb396e05699e564767c1a51a7a689f5ebccec9b1c`
- Enthaltene Dateien (10): `core/git.ts`, `core/main.ts`, `core/preload.ts`, `shared/project.ts`, `tests/git.test.ts`, `tests/project-ui.mjs`, `ui/conflict.tsx` (neu), `ui/git-tab.tsx`, `ui/workspace.css`, `ui/workspace.tsx`

Wiederherstellung:

```sh
# 1. Auf den main-Stand wechseln
git switch -c j08-main-pruefung 1b2f06a08466865d04d24885e10e315c9e15215f

# 2. Teile zusammenfügen und dekodieren
cat j08-main.patch.gz.b64.part* | base64 -d | gzip -d > j08-main.patch
# Gegenprobe: sha256sum j08-main.patch muss die oben genannte Summe ergeben

# 3. Patch anwenden
git apply j08-main.patch
git add -A

# 4. Ergebnis prüfen
git diff --cached 3685adebc3a3 -- core shared tests ui
# Erwartet: keine Ausgabe
```

## Metadaten des ursprünglichen Commits

- Commit: `ee4e4b1be2a4fccea6bde5a643bf172c0b3ac88a`
- Baum: `32b487af376a99746dbfe799b9347876f5543187`
- Parent: `a18dc69f91e56acdedeb6c31cc610fbdddc1ccd4`
- Autor/Committer: `Freebuff <noreply@freebuff.com>`
- Datum: `2026-12-29T17:56:00Z`
- Nachricht: `J08: Konflikte getrennt anzeigen und manuell auflösen` mit Freebuff-Footer

## Grenzen

- Der Patch ist gegen `a18dc69f91e5` gedacht. Auf einem neueren `main` (z. B. [[Git-Verlauf/1b2f06a08466]]) sind Konflikte zu erwarten, besonders in `core/git.ts`, `core/main.ts`, `core/preload.ts`, `shared/project.ts`, `ui/workspace.tsx` und `ui/workspace.css`.
- Vor einer Übernahme auf `main` müssen Build, Tests und Oberflächentests erneut laufen.
- Keine Zugangsdaten oder sensiblen Rohdaten in der Beilage.

## J10-Beilage · Projektmanifest

Für J10 liegen zwei getrennte Beilagen auf `freebuff/j10-projektmanifest`:

- `j10-code.patch.gz.b64.part*` ist der reine Quelltext-Patch von [[Git-Verlauf/1b2f06a08466]] auf den
  Implementierungscommit [[Git-Verlauf/b486487]] (11 Dateien in `core/`, `shared/`, `tests/`, `ui/`).
  Anwenden auf `1b2f06a08466` mit `git apply` und `git add -A` ergibt den Baum
  `6586e1fafabc289a37177a46fc819acb94c64179`.
- `j10-doku.patch.gz.b64.part*` ergänzt die gegenüber [[J08]] geänderten und neuen Dokumente
  (`docs/uebergaben/J10.md` und `docs/agentenverlauf/Freebuff-2/`). Die übrigen Dokumente des
  Verlaufs sind identisch mit dem Stand `d297d62` auf `freebuff/j08-konflikte`.

Die Prüfsummen, der genaue Dateiinhalt und die Wiederherstellungsschritte stehen in
`J10-SICHERUNG.md` auf dem Branch `freebuff/j10-projektmanifest`. Direkter `git push` blieb ohne
Zugangsdaten blockiert; die Beilagen wurden wie bei J08 über die GitHub-Integration hochgeladen.

## Stand 30.12.2026 · Quelldateien direkt auf GitHub

**J10 vollständig:** Auf `freebuff/j10-projektmanifest` liegen alle 11 Quelldateien als reguläre
Dateien (Commit `25ee865a2e44a2c7d1bc46a25f97a2138371dbca`, Tree
`2cf2f2fc0d93e9b466d2c223b41327ba444ad321`): `core/main.ts`, `core/manifest.ts`,
`core/preload.ts`, `core/projects.ts`, `core/schema.ts`, `shared/api.ts`, `shared/manifest.ts`,
`tests/manifest-ui.mjs`, `tests/manifest.test.ts`, `ui/manifest.tsx`, `ui/workspace.tsx`.
Die Patchbeilagen bleiben als Sicherung erhalten.

**J08 teilweise:** Auf `freebuff/j08-konflikte` liegen 8 der 10 Quelldateien als reguläre Dateien
(Commit `cf03828e5dd3e5d5c1e4f7be56a2df7099700518`, Tree
`94d933f62f1ea491235ef037b6db9a28e327a822`): `core/main.ts`, `core/preload.ts`,
`shared/project.ts`, `tests/project-ui.mjs`, `ui/conflict.tsx`, `ui/git-tab.tsx`,
`ui/workspace.css`, `ui/workspace.tsx`. Die beiden großen Dateien `core/git.ts` (66.233 Byte) und
`tests/git.test.ts` (71.017 Byte) konnten wegen der Nutzlastgrenze der GitHub-Integration nicht als
einzelne Blobs hochgeladen werden (31,5 KB gingen durch; 66–71 KB wurden abgewiesen). Unter
diesen beiden Pfaden stehen auf dem Branch noch die **alten Fassungen** aus `d297d62`
(`core/git.ts` Blob `b2af8b26b4f5f759c1f611a15c4139de5ee49c6b`, `tests/git.test.ts` Blob
`a8e1066a74a958e53d7fea287f059bd337de4676`); sie müssen vor Build/Integration durch die
Patch-Fassungen ersetzt werden. Die vollständigen J08-Fassungen liegen prüfsummenverifiziert in
`j08-main.patch`.

### Wiederherstellung der fehlenden zwei J08-Dateien

Basiscommit: `1b2f06a08466865d04d24885e10e315c9e15215f`. Patch `j08-main.patch`:
SHA-256 `f9d42467cc1182036d96917dfe1cbc9f274c4dee60f6c1b8a2b25f73c574ad50`.

```sh
# 1. Patch aus den GitHub-Teilen von freebuff/j08-konflikte zusammensetzen
cat docs/agentenverlauf/Freebuff-2/Anhang/j08-main.patch.gz.b64.part* | base64 -d | gzip -d > /tmp/j08-main.patch
sha256sum /tmp/j08-main.patch   # f9d42467cc1182036d96917dfe1cbc9f274c4dee60f6c1b8a2b25f73c574ad50

# 2. Auf den Basiscommit anwenden; erwarteter Quellbaum
git switch -c j08-rest 1b2f06a08466865d04d24885e10e315c9e15215f
git apply /tmp/j08-main.patch
git add -A
git write-tree                  # 859af091f5ab5132c615ddc85e9148b4bf16370e

# 3. Gegenprobe der beiden fehlenden Dateien
git hash-object core/git.ts      # 0aa9d3f29117f4ee5c41649dcc77cfe4e4a12713
git hash-object tests/git.test.ts # 56235807d8be7f3f589e0c191b9ec007b6161af7
```

Danach `core/git.ts` und `tests/git.test.ts` aus diesem Stand in den Integrationsbranch übernehmen.
Der Stand enthält alle 10 J08-Quelldateien; Blob-IDs der übrigen 8: `core/main.ts`
`c6b1aefa64344dfcc8d57f11cffdcef794471e7f`, `core/preload.ts`
`95f454d4da64b20006ee205c06b70859e3244297`, `shared/project.ts`
`c05ce6082b2e9d7ffc3199d38b48ab798e79e5c4`, `tests/project-ui.mjs`
`390d7b1c08207d7c19bc7cfbc5329db96b1ba33c`, `ui/conflict.tsx`
`4397d969b8fc620e52334edf227a807911e86482`, `ui/git-tab.tsx`
`0cf7ad878062dd14eef4b832c6f71939593d50a9`, `ui/workspace.css`
`cdd251dc1883a21c606480c6cd4e7ce54f7502f7`, `ui/workspace.tsx`
`a2a76075d7c901e45b0410c2c77f5507f5a9386e`.

## Stand 01.01.2027 · N05b: J08 vollständig auf GitHub

Der Branch `freebuff/j08-konflikte` trägt den vollständigen Merge-Stand als Commit
`8d9ee40a37374c5e41f316f10a1a64c43c9d40ed` (Baum
`5d5432a1096b612a6017c7dc3f85ceee76b6987f`, Eltern
`71d5f9466d996f3c8fd802a7585edaa3ded9d27b` und
`1b2f06a08466865d04d24885e10e315c9e15215f`). Alle 10 J08-Quelldateien liegen als
reguläre Dateien im Baum; `core/git.ts` hat Blob
`0aa9d3f29117f4ee5c41649dcc77cfe4e4a12713` (49.129 B), `tests/git.test.ts` Blob
`b68cefa7b0fe821b9458dcaaaec846d4dc95cd58` (71.952 B, inklusive Abbruchtest nach
`merge --abort`). Die temporäre Workflow-Datei wurde im Zielbaum entfernt; die
vorbereitenden Workflow-Commits `52fc417`, `6441f04` und `71d5f94` bleiben in der
Historie. Die Patchbeilagen bleiben als Sicherung erhalten.

Der vorherige Abschnitt „Stand 30.12.2026 · Quelldateien direkt auf GitHub“ beschreibt
den Zwischenstand vor dem Merge und ist damit historisch.
