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
