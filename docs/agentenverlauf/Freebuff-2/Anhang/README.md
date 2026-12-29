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
