# J11-Sicherung · 30.12.2026

Branch `freebuff/j11-wissen-skills` · Basis J10 `f5790f03bd11ab2e40d7610f6e255d8e1adf0863` (GitHub) bzw.
lokaler J10-Stand `3ed81a4011f6d4eedabcd86881d2cc0e556b2508`.

## Direkte Dateien auf dem Branch

- J11a: `shared/exchange.ts`, `core/exchange-state.ts`, `core/exchange.ts`, `core/memory.ts`,
  `docs/uebergaben/J11.md`, `docs/agentenverlauf/Freebuff-2/Aufgaben/J11.md`,
  `docs/agentenverlauf/Freebuff-2/Uebergaben/2026-12-30-j11.md`.
- J11b: `ui/exchange.tsx`, `ui/exchange.css` und diese Sicherung.

## Patchbeilagen

- `j11b-code.patch.gz.b64.part0`–`.part1`: Quelländerungen J11b (`core/main.ts`,
  `core/preload.ts`, `shared/api.ts`, `ui/exchange.tsx`, `ui/exchange.css`, `ui/workspace.tsx`,
  `ui/library.tsx`, `ui/skills.tsx`). Basis für die Quelltexte ist der lokale J11a-Stand
  `5e75336`; die Basis-Quelldateien sind auf dem GitHub-J11a-Baum identisch.
  SHA-256 des entpackten Patches: `38589d555ffa24e444f969613585aae9f3dddb327277a527424d22e658d8575b`.
- `j11a-nachweis.patch.gz.b64.part*`: Tests (`tests/exchange.test.ts`,
  `tests/exchange-safety.test.ts`) und vollständige Verlaufsdokumente; Basis `3ed81a4`.
  SHA-256 des entpackten Patches: `132e35d44b82dd70a223424c97b99523a0e8d4c11dea353008a31b198e12deaf`.

Wiederherstellung aus den Base64-Teilen:

```sh
cat docs/agentenverlauf/Freebuff-2/Anhang/j11b-code.patch.gz.b64.part* | base64 -d | gzip -dc > j11b-code.patch
git apply --check j11b-code.patch
git apply j11b-code.patch
```

Lokal ist J11b vollständig in Commit `7f986e3` enthalten; Build bestanden, Gesamtlauf 52 Dateien,
393 bestanden, 1 übersprungen. Die Oberfläche wurde in der Linux-Cloud nicht in Electron
ausgeführt. Kein Push auf `main`, kein Force-Push.
