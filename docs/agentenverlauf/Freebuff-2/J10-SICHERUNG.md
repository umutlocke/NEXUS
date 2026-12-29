---
typ: sicherung
agent: Freebuff-2
aufgabe: "[[J10]]"
branch: freebuff/j10-projektmanifest
basis_commit: 1b2f06a08466865d04d24885e10e315c9e15215f
erstellt: 2026-12-29
tags:
  - nexus
  - freebuff-2
  - j10
  - patch
---

# J10 · Sicherung auf freebuff/j10-projektmanifest

Der Branch `freebuff/j10-projektmanifest` geht von `main` = `1b2f06a08466865d04d24885e10e315c9e15215f` aus. Ein direkter `git push` war in der Freebuff-Cloud ohne Zugangsdaten nicht möglich; der vollständige Baum überschreitet die Nutzlastgrenze der GitHub-Integration. Deshalb liegen die Quelldateien und Dokumente als zwei geteilte, komprimierte Patchbeilagen auf dem Branch. Die lokale Arbeitskopie enthält die Commits:

- `b48648745adb285f770d5f2db86e841b376f99dc` · J10: Projektmanifest mit stabiler Kennung, Export und Import (Baum `6586e1fafabc289a37177a46fc819acb94c64179`)
- `ec64d8856cff522da6ea6b3786bb7d2695033920` · Freebuff-2: J10-Übergabe und Agentenverlauf ergänzen (Zwischenstand)
- `eada749b4d46d395861a8bc1c63abc58008ecfa3` · Freebuff-2: J10-Sicherungsweg und Patchbeilage dokumentieren (HEAD; Baum `7ce7b83d068ad6462e6a7c3553c2c74006ca7824`)

## Dateien auf dem Branch

- `docs/agentenverlauf/Freebuff-2/Anhang/README.md` · Anleitung für J08- und J10-Beilagen
- `docs/agentenverlauf/Freebuff-2/Anhang/j10-code.patch.gz.b64.part00` bis `.part02` · Quelltext-Patch
- `docs/agentenverlauf/Freebuff-2/Anhang/j10-doku.patch.gz.b64.part00` bis `.part04` · Dokumentations-Patch
- `docs/agentenverlauf/Freebuff-2/J10-SICHERUNG.md` · diese Datei

## Prüfsummen und Größen

| Datei | Größe | SHA-256 |
|---|---|---|
| `j10-code.patch` (dekodiert) | 67954 | `24b47506e2a32bbd19423368d6000ab212b8a828878fb675115afa288ff7152c` |
| `j10-code.patch.gz` | 15932 | `a36de5b468ee1a41f85762d40c3fe1af49ee6d98716039be2455e6f8297ae341` |
| `j10-code.patch.gz.b64` | 21524 | `c1f69002c4e4807fe23a670e33fa1b85356e81a8459cf969bcaefff5b125d255` |
| `j10-doku.patch` (dekodiert) | 91027 | `9f5169ab5ae55d0d7f4a0af8b6d156661012713a00137ec068af4062d607a075` |
| `j10-doku.patch.gz` | 26903 | `4e3617221acb4c45fc39c5e2195185b4c9043db52f6bafd17ac660bb41b6d904` |
| `j10-doku.patch.gz.b64` | 36344 | `5e1da461ae8258e50b82b259cf69c3d839536d11bc5039e8a19bf799882ff2ee` |

## Wiederherstellung

```sh
# 1. Auf den Ausgangsstand wechseln
git switch -c j10-pruefung 1b2f06a08466865d04d24885e10e315c9e15215f

# 2. Code-Patch zusammensetzen und anwenden
cat j10-code.patch.gz.b64.part* | base64 -d | gzip -d > /tmp/j10-code.patch
sha256sum /tmp/j10-code.patch   # 24b47506e2a32bbd19423368d6000ab212b8a828878fb675115afa288ff7152c
git apply /tmp/j10-code.patch
git add -A
git write-tree             # 6586e1fafabc289a37177a46fc819acb94c64179

# 3. Dokumentations-Patch zusammensetzen und anwenden
cat j10-doku.patch.gz.b64.part* | base64 -d | gzip -d > /tmp/j10-doku.patch
sha256sum /tmp/j10-doku.patch   # 9f5169ab5ae55d0d7f4a0af8b6d156661012713a00137ec068af4062d607a075
git apply /tmp/j10-doku.patch
git add -A

# 4. Ergänzende, unveränderte J08-Dokumente aus freebuff/j08-konflikte (d297d62) übernehmen
#    (12 Dateien: Anhang-Teile, Fork-Dokumentation, Aufgaben/J08, FORK-URSPRUNG, ältere Übergaben)
git checkout d297d62de04e4a076c34c2723a95b622b23583ea -- \
  docs/agentenverlauf/Freebuff-2/Anhang/j08-konflikte.patch.gz.b64.part* \
  docs/agentenverlauf/Freebuff-2/Anhang/j08-main.patch.gz.b64.part* \
  docs/agentenverlauf/Freebuff-2/Aufgaben/Fork-Dokumentation.md \
  docs/agentenverlauf/Freebuff-2/Aufgaben/J08.md \
  docs/agentenverlauf/Freebuff-2/FORK-URSPRUNG.md \
  docs/agentenverlauf/Freebuff-2/Uebergaben/2026-12-29-j08-main.md \
  docs/agentenverlauf/Freebuff-2/Uebergaben/2026-12-29-j08-und-doku.md
git add -A
git write-tree             # 7ce7b83d068ad6462e6a7c3553c2c74006ca7824

# 5. Prüfen und bauen
npm ci --ignore-scripts    # in dieser Cloud nötig; sonst npm ci
npm run build
npx vitest run --testTimeout=30000
```

Der Code-Patch enthält 11 Dateien in `core/`, `shared/`, `tests/`, `ui/`. Der Dokumentations-Patch enthält die 10 gegenüber dem J08-Bestand geänderten oder neuen Dokumente. Die übrigen 12 Dokumente sind mit `d297d62` identisch. Keine Zugangsdaten oder sensiblen Rohdaten in den Beilagen.
