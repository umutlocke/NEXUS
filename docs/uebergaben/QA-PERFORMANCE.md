# QA · Performance-Analyse QA01–QA06

Branch: `freebuff/qa-performance` · Arbeitsbeginn auf `144d061acabb828f88a30f3b7b92994a921b8065` (`main`); der GitHub-Branch wurde von `main@8b316c2` abgezweigt (dort ist die J11d-Integration bereits enthalten).
Vorschlag für den Status: teilweise · Analyse und Messläufe abgeschlossen; Plattform-, Hardware-GPU- und Echt-CLI-Messungen stehen offen
Bereit zur Integration: ja, Stand `1dfe88acc21cfa9c51b17ed6d9dda6e87c5def0d` (Prüfstand, Messläufe und Bericht); Abschlusskorrekturen in diesem Commit

## Änderungen für den Nutzer

Keine Änderung an der Anwendung. Neu sind ausschließlich der Performance-Prüfstand unter `tests/qa/` und dieser Bericht. Die Messläufe belegen:

- Start bis zur bedienbaren Oberfläche: median 0,71 s (leeres Profil, warm) und 1,46 s (mit synthetischen Daten der Stufe 1) in der Linux-Software-VM.
- Leerlauf und minimiert: 0 % CPU-Median, ca. 294 MiB bzw. 285 MiB PSS; minimiert wurde nichts dauerhaft berechnet.
- Aktive Ansichtswechsel: 131,62 % CPU-Median (eines Kerns, 2-vCPU-VM), PSS-Median 499,8 MiB; nach 10 s Ruhe fiel der PSS auf 329,7 MiB zurück.
- Parallelität: Die Produkt-Queue begrenzt auf 4 gleichzeitige Plätze. 8 angeforderte Aufträge laufen in zwei Wellen (3,37 s statt ca. 1,7 s); die Provider-Ebene führt 8 gleichzeitige Offline-Aufrufe in ca. 1,69 s aus.
- Planetenanimation auf `codex/n05-startseite@133ce03`: aktiv 165,35 % CPU-Median und 12,7 fps gegenüber pausiert 0 % CPU und 60,9 fps; PSS +40 MiB. Die VM rendert ausschließlich in Software; die Hardware-GPU-Wirkung ist ungemessen.
- Hintergrundarbeit: nach 15 Ansichtszyklen konstante DOM-/Listener-Zahlen, kein Prozess- oder FD-Leck, 0 Restprozesse nach dem Schließen.

## Verlauf

| Datum | Teilphase | Ergebnis | Commit |
|---|---|---|---|
| 01.01.2027 | QA01 | Prüfstand und Startzeitmessung | `179e1c2d968674d9047930cb1872447c88ac00ca` |
| 01.01.2027 | QA02 | RAM-/CPU-Messung idle, minimiert, aktiv | `c1b3c542b5b5eabbe7280038323532727394f0c6` |
| 01.01.2027 | QA03 | Parallelität 1/2/4/8 | `b27fb7986897eb03b79e9e21011f9a8bb9c407cc` |
| 01.01.2027 | QA04 | Planetenanimation auf `codex/n05-startseite` | `5cbb08632b349eb2b7380921b32b990f2897d529` |
| 01.01.2027 | QA05 | Hintergrundprozesse, Timer, Ressourcenfreigabe | `0f39a2596fca246df83e82193a18b9fb26e38834` |
| 01.01.2027 | QA06 | Gesamtbericht | `e5f071a8c52ce6cac8db568ea9663d1d38ef8613` |
| 01.01.2027 | QA06 | Branchbasis im Bericht korrigiert | `1dfe88acc21cfa9c51b17ed6d9dda6e87c5def0d` |
| 01.01.2027 | QA06 | Abschlusskorrekturen (CPU-Anteil, Testlauf-Einordnung, QA05-Trefferzahl, Serializer) | Commit dieses Dokuments (SHA im Abschlussbericht) |

## Messumgebung und Grenzen

- Linux-Test-VM (Ubuntu 24.04, x64), 2 vCPU, 3,8 GiB RAM, Node v24.22.1, Electron 45.8.2, Xvfb mit Openbox.
- Kein Hardware-GPU-Gerät (`/dev/dri` fehlt). Electron wurde mit Software-Rendering betrieben; die GPU-Prozess-CPU ist deshalb kein Maß für einen Windows- oder macOS-Rechner mit Grafikbeschleunigung.
- Synthetische, temporäre Profile aus `tests/stress/data.mjs` (Stufe 1: 50 Projekte, 100 Agenten, 1.000 Aufgaben, 5.000 Briefe, 500 Läufe, 250 Notizen, ca. 11,6 MiB). Keine echten Benutzerprofile.
- Offline-Host `tests/qa/host.cjs` ersetzt Anbieterprüfung und Modellaufrufe durch lokale Wartefunktionen. Keine CLI-, Netzwerk-, Modell- oder kostenpflichtigen Aufrufe.
- QA04 nutzt eine schreibgeschützte, gebaute Ausgabe von `codex/n05-startseite@133ce03eba1af823dcc3dfb545453138b32287fd`; der Branch wurde nicht verändert.
- Die Messläufe QA01–QA03 und QA05 liefen gegen den auf `144d061` gebauten Stand; der GitHub-Branch enthält über `8b316c2` die J11d-Integration aus `main`. Der Branchkopf wurde nach den Abschlusskorrekturen erfolgreich gebaut und mit einem kurzen QA05-Rauchlauf (1 Zyklus) geprüft; vollständige Neumessungen auf dem Branchkopf stehen aus.
- Playwright steuert Electron über das Inspector-Protokoll. Die Hintergrund-Drosselungsschalter wurden im Testhost entfernt; die Seite meldete im minimierten Zustand dennoch `visibilityState: visible`. Aussagen zu minimierter Last auf Windows/macOS sind deshalb offen.
- PSS (Proportional Set Size) stammt aus `/proc/<pid>/smaps_rollup`; RSS summiert gemeinsame Bibliotheken mehrfach. CPU-Prozent bezieht sich auf einen Kern (100 % = ein voll ausgelasteter Thread); die 2-vCPU-VM kann insgesamt bis 200 % liefern.

## QA01 · Startzeit und Ladeflächen

Befehl: `NEXUS_QA_OUT=... node tests/qa/startup.mjs` (realer Main-Einstieg, echte Anbieterprüfung, keine Modellaufrufe; Instrumentierung nur als Zeitmarken in `tests/qa/startup-host.cjs`).

| Profil | Läufe | Bis Fenster (median) | Bedienbar (median) | Anbieter fertig (median) | PSS (median) | JS-Heap | DOM-Knoten |
|---|---|---|---|---|---|---|---|
| Kalt, leer | 1 | 1.118 ms | 1.786 ms | 1.827 ms | 290,6 MiB | 4,0 MiB | 489 |
| Warm, leer | 5 | 712 ms (487–810) | 1.272 ms (880–1.319) | 1.286 ms (889–1.329) | 284,2 MiB | 4,0 MiB | 489 |
| Synthetisch, Stufe 1 | 2 | 853 ms (426–854) | 1.456 ms (737–1.456) | 1.481 ms (750–1.481) | 297,9 MiB | 4,5 MiB | 2.417 |

Phasen und Details:

- Kalt leer: `mainLoadMs` 68, `appReadyMs` 494, `openProfileMs` 62, `probeBatchMs` 166; Navigation: DOMContentLoaded 421 ms, First Contentful Paint 652 ms.
- Warm leer: `mainLoadMs` 31–75, `appReadyMs` 219–453, `openProfileMs` 15–26, `probeBatchMs` 54–105; FCP 328–492 ms.
- Synthetisch: `openProfileMs` 119 ms (erster Lauf) bzw. 29 ms (zweiter Lauf); FCP 196–340 ms; Seed dauerte 6,7 s und gehört nicht zum App-Start.
- Prozessbaum: 6 Prozesse (Main, 2× Zygote, Utility, GPU, Renderer), 71–74 Threads, 227 Dateideskriptoren. PSS-Anteile im Leerlauf ungefähr: Main 112 MiB, Renderer 80 MiB, GPU 33 MiB, Utility 32 MiB, Zygoten 34 MiB.
- Anbieterstatus in der VM: Codex/Claude „CLI fehlt“, Ollama/LM Studio „Nicht erreichbar“, OpenAI/Anthropic/Compatible „Deaktiviert“. Die Prüfung läuft nach `win.loadURL` asynchron und blockiert die Bedienbarkeit nicht.
- Gebaute Oberfläche (gzip -9): `index`-JS 224.885 Byte, `index`-CSS 16.500 Byte, Lazy-Chunk `console` 83.250 Byte + 1.411 Byte CSS, Lazy-Chunk `network` 48.100 Byte + 1.178 Byte CSS.

Potenzielle Flaschenhälse, nach Messanteil:

1. Electron-Start und Fensteraufbau: 0,43–1,12 s bis zum Fenster, dominiert von Prozessstart, `app.whenReady` (219–494 ms) und Fensterzuordnung. Das ist der größte Posten und ohne Produktivänderung kaum weiter reduzierbar.
2. Renderer-Initialisierung und Datenmenge: 2.417 statt 489 DOM-Knoten und 317 statt 215 Listener im synthetischen Profil; der Median bis bedienbar lag mit synthetischem Profil um ca. 0,18 s höher als warm-leer (1.456 ms gegenüber 1.272 ms), die Einzelwerte schwanken stark. Der erste synthetische Lauf hatte zusätzlich 119 ms Profilöffnung.
3. Profilöffnung: `openProfile` prüft Schema, macht bei Bedarf `backupBeforeUpgrade` und öffnet danach `History` (Migrationen). 15–119 ms in dieser VM; mit größeren Profilen und Sicherung wächst der Anteil. Die Sicherung ist bewusst vorgeschaltet und bleibt unverändert.
4. Anbieterprüfung: in der VM 35–166 ms, weil keine CLIs vorhanden sind. Auf einem Rechner mit installierten CLIs können mehrere Prozesse parallel gestartet werden; die Prüfung hat 15-s-Zeitlimits und kann bis zu deren Ablauf „Wird geprüft“ zeigen. Echte CLI-Startkosten sind nicht gemessen.
5. Lazy geladene Ansichten (Console, Network/Graph) halten den Start klein; der erste Aufruf einer Ansicht kostet danach zusätzlich Lade- und Parsezeit.

## QA02 · RAM und CPU im Leerlauf, minimiert und aktiv

Befehl: `NEXUS_QA_OUT=... node tests/qa/resources.mjs` (20 s je Phase, 1-s-Abtastung, Offline-Host, synthetisches Profil Stufe 1).

| Phase | CPU-Median (min–max) | CPU-Mittel | PSS-Median (min–max) | RSS-Median | Threads | FDs | JS-Heap | DOM-Knoten | FPS |
|---|---|---|---|---|---|---|---|---|---|
| Leerlauf | 0 % (0–2,83) | 0,19 % | 294,0 MiB (293,8–296,1) | 644,2 MiB | 71–72 | 227 | 4,5 MiB | 2.412 | 61,1 |
| Minimiert | 0 % (0–11,59) | 1,28 % | 285,0 MiB (283,5–293,2) | 635,8 MiB | 71 | 227 | 4,5 MiB | 2.412 | 60,1 |
| Aktiv | 131,62 % (89,99–177,12) | 134,14 % | 499,8 MiB (342,5–609,3) | 887,0 MiB | 72–76 | 229–249 | 8,4 MiB | 10.544 | 61,1 |

- Leerlauf: alle Rollen-Median 0 %; der Renderer bleibt bei 61 fps, ohne nennenswerte CPU zu verbrauchen.
- Minimiert: `win.isMinimized()` war `true`, `win.isVisible()` `false`; die Seite meldete aber `document.visibilityState: visible`. Median-CPU 0 %, einzelne Hauptprozess-Spitze 11,59 %; PSS fiel um ca. 9 MiB. Die FPS-Messung im minimierten Zustand ist wegen der fehlenden Drosselung in dieser Umgebung nur eingeschränkt aussagekräftig.
- Aktiv: 6 Runden in 20 s, Median 3.169 ms je Runde; jede Runde wechselte Neuer Auftrag → Leitstand → Aufgaben → Chats mit langem Chat und Texteingabe → Ergebnisse → Wissen → Graph → Leitstand. Rollen-Median: Main 29,16 %, Renderer 58,19 %, GPU 20,16 % (jeweils ein Kern). PSS-Anstieg median ca. +206 MiB gegenüber Leerlauf; Spitze 609,3 MiB. Die FDs stiegen vorübergehend auf 249 und fielen nach der Messung nicht sofort zurück; QA05 zeigt keinen dauerhaften FD-Zuwachs (konstant 107 im Main, 35 im Renderer).
- Bewertung: Leerlauf und minimiert sind unauffällig. Die aktive Last entsteht überwiegend aus Renderer-Arbeit und Software-Neuzusammensetzung des Graphen; die VM mit 2 Kernen wird dabei zu ca. zwei Dritteln ausgelastet. Der Speicherbedarf ist dynamisch und fällt nach Ruhe zurück (siehe QA05). Hardware-GPU- und Windows-/macOS-Werte fehlen.

## QA03 · 1, 2, 4 und 8 parallele Agenten

Befehl: `NEXUS_QA_OUT=... node tests/qa/parallel.mjs` (Offline-Host, `NEXUS_QA_CALL_MS=1500`, synthetisches Profil Stufe 1; jede Queue-Stufe mit eigener Profilkopie).

Queue-Ebene (echte Chat-Aufträge in getrennten Räumen, Anbieter streamt 10 Teile):

| Angefordert | Einstellung | Gleichzeitige Aufrufe | Aufrufe gesamt | Dauer | CPU-Median (max) | PSS-Median | PSS nach Lauf | Heap vorher → nachher | DOM-Knoten | Prozesse |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 1 | 1 | 1 | 1.706 ms | 26,33 % (47,37) | 317,3 MiB | 329,0 MiB | 4,5 → 4,9 MiB | 2.412 | 6 |
| 2 | 2 | 2 | 2 | 1.748 ms | 27,46 % (56,46) | 317,4 MiB | 329,5 MiB | 4,5 → 5,2 MiB | 2.412 | 6 |
| 4 | 4 | 4 | 4 | 1.802 ms | 26,68 % (91,14) | 319,9 MiB | 332,1 MiB | 4,5 → 5,2 MiB | 2.412 | 6 |
| 8 | 4 (Maximum) | 4 | 8 | 3.366 ms | 26,55 % (128,21) | 333,9 MiB | 352,7 MiB | 4,5 → 5,2 MiB | 2.412 | 6 |

Provider-Ebene (1/2/4/8 wirklich gleichzeitige Offline-Aufrufe, ohne Queue, UI und Datenbank):

| Aufrufe | Max. gleichzeitig | Dauer | CPU-Median (max) | PSS-Median | Threads | FDs | Prozesse |
|---|---|---|---|---|---|---|---|
| 1 | 1 | 1.687 ms | 0 % (13,46) | 296,4 MiB | 74 | 227 | 6 |
| 2 | 2 | 1.696 ms | 0 % (0) | 296,4 MiB | 74 | 227 | 6 |
| 4 | 4 | 1.690 ms | 0 % (0) | 296,6 MiB | 74 | 227 | 6 |
| 8 | 8 | 1.691 ms | 0 % (6,57) | 296,2 MiB | 74 | 227 | 6 |

Befunde:

- `shared/queue.ts` begrenzt `parallel` auf 1 bis 4. Direkte `Auftrag`-Aufträge teilen sich zusätzlich die Lane `Auftrag`; dadurch läuft immer nur ein direkter Auftrag gleichzeitig, unabhängig von der Einstellung. Die Messung mit 8 Chat-Aufträgen belegt maximal 4 gleichzeitige Aufrufe und zwei Wellen (3,37 s).
- Die Queue-Messung enthält UI-Aktualisierung, Streaming-Teile und SQLite-Schreibvorgänge; daher ca. 26 % CPU-Median. Die Provider-Ebene mit reinen Zeitgebern kostet praktisch keine CPU und keinen messbaren Speicherzuwachs.
- Keine Fehler in `errors`; alle Läufe blieben bei 6 Prozessen. Die reale Last durch 8 externe CLI-/Modellprozesse (RAM, CPU, GPU/VRAM) ist nicht gemessen und hängt vom Anbieter und Rechner ab.
- Empfehlung: Die Grenze 4 sichtbar dokumentieren. Für echte 8-fach-Parallelität wären eine bewusste Erhöhung des Limits, eine Ressourcenschranke (RAM/Kerne) und ein eigener Test mit 8 kontrollierten Prozessen nötig; ohne diese Schranke sollte 4 das Maximum bleiben.

## QA04 · Animierter Binärplanet

Branch `codex/n05-startseite`, Commit `133ce03eba1af823dcc3dfb545453138b32287fd`, schreibgeschützt exportiert und gebaut. Befehl: `NEXUS_QA_APP=<Pfad> NEXUS_QA_BRANCH_COMMIT=133ce03... NEXUS_QA_OUT=... node tests/qa/planet.mjs` (15 s je Phase).

Struktur: 79 Glyphenzeilen mit 7.852 Zeichen, 6 Orbitsterne (3 nah, 3 fern), 708 HTML- und 480 SVG-Knoten. CSS: `binarySpin` 180 s, `agentOrbit, agentLayer` 36 s, `offset-path`-Pfad pro Stern, `filter: drop-shadow(...)`, `will-change: auto`; eine `prefers-reduced-motion`-Regel ist vorhanden. Der Pausier-Schalter setzt `data-paused` und `animation-play-state: paused`.

GPU-Status der VM: `2d_canvas: unavailable_software`, `gpu_compositing: disabled_software`, `opengl: disabled_off`, `rasterization: disabled_software`, `webgl: unavailable_software`, kein `/dev/dri`.

| Phase | CPU-Median (min–max) | Renderer | GPU-Prozess | PSS-Median | RSS-Median | FPS | JS-Heap | DOM-Knoten |
|---|---|---|---|---|---|---|---|---|
| Aktiv 1 | 165,35 % (159,27–192,04) | 112,05 % | 56,34 % | 352,4 MiB | 704,6 MiB | 12,7 | 4,2 MiB | 1.030 |
| Pausiert | 0 % (0–7,83), Mittel 0,97 % | 0 % | 0 % | 312,4 MiB | 664,8 MiB | 60,9 | 4,8 MiB | 1.031 |
| Aktiv 2 | 157,75 % (142,39–179,55) | 110,99 % | 50,74 % | 342,1 MiB | 694,9 MiB | 11,3 | 4,8 MiB | 1.032 |

Vergleich: aktiv median 165,35 % CPU (82,7 % der 2-vCPU-Gesamtkapazität; der zweite aktive Lauf mit 157,75 % entspricht 78,9 %) und 11–13 fps; pausiert 0 % CPU und ca. 61 fps; PSS +40 MiB. Alle Werte gelten für Software-Rendering ohne GPU; die Animation ist in dieser Umgebung klar der größte Einzelverbraucher im Leerlauf der Startseite. Auf echter Hardware kann die GPU-Arbeit anders verteilt sein; das muss vor der Integration auf Windows/macOS mit GPU gemessen werden.

Konkrete Optimierungen (zuständig: Claude 1.1 / Branch-Eigner, nicht in diesem Auftrag umgesetzt):

1. Animation zusätzlich zur reduzierten Bewegung pausieren, wenn das Fenster minimiert, verdeckt oder nicht sichtbar ist. Nicht nur auf `document.hidden` setzen: in der VM blieb der Wert trotz minimiertem Fenster `visible`. Ein Fensterereignis (minimize/blur/hide) ist nötig.
2. Rasterkosten senken: `drop-shadow` pro Stern und `offset-path` mit `will-change: auto` erzeugen viele Neuzeichnungen. Kandidaten sind eine vorgerenderte Leuchtgrafik statt Filter, Compositor-freundliche Transforms, ein statisches Globus-Rasterbild oder weniger Glyphenzeilen.
3. Nach der Umsetzung auf einem GPU-Rechner aktiv vs. pausiert vs. minimiert messen; Zielwerte vor Beta 8 festlegen (z. B. kein dauerhafter CPU-Kernverbrauch im Leerlauf, stabile Bildrate auf schwacher Hardware). Keine pauschale Senkung der Bildrate als Ersatz für die Rasteroptimierung.

## QA05 · Hintergrundprozesse, Timer, Polling und Ressourcen

Befehl: `NEXUS_QA_OUT=... node tests/qa/background.mjs` (15 Ansichtszyklen, Ergebnis-Suche über den echten Worker, Offline-Host, synthetisches Profil Stufe 1).

Laufzeitbefunde:

- Zyklusdauer: Median 2.516 ms (1.651–3.896 ms). Nach Zyklus 1 blieben DOM-Knoten (3.621) und Listener (357) über alle Prüfpunkte (Runden 3, 6, 9, 12, 15) konstant. JS-Heap 6,6 → 7,9 MiB (+1,3 MiB), Main-Heap 9,8 → 10,1 MiB.
- Prozessbaum durchgehend 6 Prozesse; Main-Threads 34–35, Main-FDs konstant 107, Renderer-Threads 12–13, Renderer-FDs konstant 35. PSS stieg während der Zyklen von 354,7 auf 462,0 MiB, fiel nach 10 s Ruhe und GC auf 329,7 MiB (Baseline 297,1 MiB; ca. +33 MiB Caches). CPU nach den Zyklen: Median 0 %, Mittel 3,27 %, Max 15,05 % (einzelne Abkühlspitze).
- Ergebnis-Suche: erster Aufruf 3.532 ms (Worker-Start), fünf weitere 482–663 ms; 25 Treffer, `more: true`. Main-Threads blieben 35, FDs 107 (kein Worker-Thread- oder FD-Leck). Eine aktive Ressource blieb jedoch dauerhaft von `PipeWrap: 1` auf `PipeWrap: 2` erhöht (auch nach fünf Suchen und 15 Zyklen konstant, also begrenzt, kein Wachstum). Ursache im Worker-/MessagePort-Lebenszyklus prüfen; Einstufung P2.
- Nach `app.close()` blieben 0 Prozesse des Baums übrig. Keine Seitenfehler.

Statische Timer- und Polling-Inventur (Main und Renderer):

| Ort | Art | Intervall / Dauer | Bedingung und Freigabe |
|---|---|---|---|
| `ui/dashboard.tsx` | `setInterval` | 60 s | Nur gemountete Leitstand-Ansicht; Aufräumen im Effekt-Cleanup; `due`-Timer einmalig |
| `ui/network.tsx` | `setInterval` | 10 s | Nur Live-Modus, sichtbar, nicht Tape; Cleanup; 220-ms-Debounce für Graph-Laden (min. 220 ms, max. 4× Ladezeit) |
| `ui/network.tsx` / `ui/map.ts` | `requestAnimationFrame` | pro Bild | Nur Graph-Ansicht; Animation nur bei Pulsen/Live-Linien; Pause bei `hidden`/pausiert; `dispose()` beim Verlassen |
| `ui/collab.tsx` | `setInterval` | 15 s | Nur bei geöffnetem Raum und `!document.hidden`; zusätzlich 1-s-Lesesync nach Streaming; Cleanup |
| `ui/activity.tsx` | `setInterval` | 1 s | Nur während laufender Aufträge; Laufzeitanzeige |
| `ui/timeline.tsx` | `setTimeout` | 1200 ms / Geschwindigkeit | Wiedergabe; Ersetzen/Stoppen beim Verlassen |
| `ui/onboarding.tsx` | `setTimeout` | 400 ms | Entwurfs-Speicherung (Entprellung) |
| `ui/exchange.tsx`, `ui/library.tsx`, `ui/beta-download.ts` | `setTimeout` | 60 s | Object-URL widerrufen |
| `ui/desk.tsx`, `ui/desk-data.ts`, `ui/results.tsx`, `ui/finder.tsx`, `ui/letter-search.tsx`, `ui/message.tsx` | `setTimeout` | 200–2.500 ms bzw. fällig | Layout-/Such-/Meldungs-Entprellung; jeweils neu gesetzt oder aufgeräumt |
| `core/processes.ts` | `setInterval` | Prozess-Takt | Nur solange Kindprozess-Zeilen existieren; `.unref()`; `detach()` beendet |
| `core/providers.ts`, `core/git.ts`, `core/worktree-git.ts` | `setTimeout` | Aufruf-/Kill-Zeitlimits | Aufräumen bei Abschluss; Kill-Timer `.unref()`; 200-ms-Nachschlag |
| `core/local.ts`, `core/local-timeouts.ts`, `core/usage.ts` | `setTimeout` | Discovery-, Phasen-, Gesamt- und Pausenzeit | `finally`/`dispose()`/Abort räumen die Timer |
| `core/main.ts` (`search-results`) | Worker | pro Suche | Vorheriger Worker wird beendet, `reader` bei Exit zurückgesetzt; ein PipeWrap bleibt offen (siehe oben) |

Hintergrundaufgaben unter Windows (nur statisch geprüft, nicht ausgeführt):

- `install-chat-archive.ps1` registriert `NEXUS-Obsidian-Chats` (Anmeldung + alle 15 Minuten, PowerShell mit `-NoLogo -NoProfile -NonInteractive -WindowStyle Hidden`), ruft das Chatarchiv auf.
- `install-vault-sync.ps1` registriert `NEXUS-Obsidian-GitHub` (Anmeldung + alle 15 Minuten, gleiche PowerShell-Parameter), gleicht das GitHub-Vault nach Obsidian ab.
- Beide Aufgaben starten zusammen achtmal pro Stunde und Nutzer. Ein sichtbares Aufblitzen ist mit `WindowStyle Hidden` zwar reduziert, kann aber von Konsolenhost, Aufgabenplaner oder dem vorhandenen `NexusVaultStart.exe` abhängen. Ohne Windows-PC ist das nicht messbar. Zuständig für L07a und die Hintergrundfenster ist Freebuff 1; L07a liegt auf `freebuff/l07a-terminal` (`2b94d1e`, `docs/uebergaben/L07.md`) und war zum Messzeitpunkt nicht in `main`. Keine Überschneidung: QA05 hat keine Installations-, Aufgaben- oder Terminaldateien geändert und keine Systemaufgaben angefasst.

Bewertung: Im NEXUS-Prozess selbst wurde kein wachsender Timer-, DOM-, Listener-, Thread- oder FD-Verlust gefunden. Die PSS-Spitze während der Zyklen und der eine zusätzliche PipeWrap sind begrenzte Beobachtungen, keine unbegrenzten Leckbefunde. Die Windows-Aufgaben und das Aufblitzen bleiben offen bei Freebuff 1.

## QA06 · Gesamtbewertung, Prioritäten und Optimierungen

Prioritäten:

- **P0 (vor Beta 8 zu klären, nicht durch QA verursacht):** Der Basis-Testlauf auf `144d061` hat einen Fehler: `tests/graph-texts.test.ts > liefert nur Texte, die der Graph selbst zeigt` scheitert an einem SQLite-Bindeparameter (`TypeError`, `core/graph.ts:52`). Das ist kein Performancebefund und wurde wegen der Vorgabe „nur Tests/Doku“ nicht geändert; der zuständige Agent muss ihn vor der Integration beheben. Es gibt keinen neuen P0-Performancebefund: Start, Leerlauf, minimiert, Schließen und Hintergrundarbeit sind unauffällig.
- **P1:** Planetenanimation auf `codex/n05-startseite` (165 % CPU-Median, 11–13 fps in Software-VM, +40 MiB PSS); aktive Ansichtswechsel (131 % CPU, PSS bis 609 MiB in der 2-vCPU-VM); echte 8-fach-Parallelität ist im Produkt nicht konfigurierbar (Grenze 4). Plattformmessungen (Windows, macOS Intel/Apple Silicon, Hardware-GPU, echte CLI-Anbieter) fehlen vollständig.
- **P2:** PSS-Zwischenwachstum mit Rückgang nach Ruhe; ein zusätzlicher PipeWrap nach der ersten Ergebnis-Suche; statische Optimierung der beiden 15-Minuten-Aufgaben (Freebuff 1); Providerprüfung mit echten CLIs nach dem Fensterstart messen.

Konkrete Optimierungen, nach erwartetem Nutzen:

1. **Planet (Claude 1.1, P1):** Pause bei Minimierung/Verdeckung ergänzen; `drop-shadow` und `offset-path` durch compositor-freundliche Darstellung ersetzen; Globus-Glyphen optional als Rasterbild cachen. Danach GPU-Test auf Zielsystemen. Das ist die größte gemessene Einzellast.
2. **Aktive Oberfläche (Claude 1 / UI-Eigner, P1):** Vor weiterer Optimierung die Anzahl der Refresh-/Snapshot-Aufrufe pro Zyklus messen; Kandidaten sind gebündelte `notify()`-Aufrufe im Main, weniger gleichzeitige Neuberechnungen und das Verschieben schwerer Ansichtsarbeit in Leerlaufphasen. Die vorhandenen [M08](../reviews/M08-STABILITAET.md)-Maßnahmen nicht wiederholen; nur messbare Restkosten angehen.
3. **Queue-Grenze (Claude 1 / M05-Umfeld, P1):** Grenze 4 klar dokumentieren. Eine Erhöhung auf 8 nur mit Ressourcenschranke und eigenem Prozess-/Abbruchtest (Freebuff 1/Claude 2) einführen; Standard sollte bei 2–4 bleiben.
4. **Ressourcenfreigabe (P2):** PipeWrap nach Ergebnis-Suche im Main-Worker-Lebenszyklus prüfen; 30–50 Zyklen und einen Reload-Vergleich als Wiederholungsmessung fahren. Die QA-Skripte sind nicht Teil von `npm test` und benötigen eine X11-Umgebung.
5. **Windows-Hintergrundaufgaben (Freebuff 1, P2):** Live-Prüfung des Fensteraufblitzens und Vergleich mit `NexusVaultStart.exe`; bei bestätigter Ursache fensterlose Ausführung vorbereiten, ohne bestehende Aufgaben oder Obsidian-Synchronisierung zu entfernen.

## Entscheidungen

- Getrennte Messung von Produkt-Queue und Provider-Ebene, weil die Queue 8 parallele Aufträge nicht zulässt und ein Umgehen der Produktgrenze kein gültiges Produktmaß wäre.
- QA01 mit echten Anbietern, aber ohne Modellaufrufe (`invoke` im Testhost gesperrt), damit die Startmessung die reale Anbieterprüfung enthält; QA02–QA05 mit vollständig offline ersetztem Anbieter, um reproduzierbare Last ohne CLI/Netz zu erzeugen.
- QA04 über eine schreibgeschützte Exportkopie von `codex/n05-startseite`, nicht über einen Checkout oder eine Änderung des Branches.
- Keine Produktivcode-, Schema-, IPC- oder Abhängigkeitsänderung; alle Befunde sind dokumentiert und den zuständigen Eignern zugeordnet.
- Ergebnisdateien werden für die Ablage verdichtet (ohne Rohprobenschleifen); die Skripte mit `NEXUS_QA_OUT` erzeugen die vollständige Zusammenfassung erneut.

## Fehlgeschlagene Wege

- 8 parallele Aufträge direkt über die Queue zu erzwingen, ist durch das Produkt begrenzt (`shared/queue.ts`, Maximum 4) und wurde nicht umgangen; stattdessen getrennte Provider-Messung.
- Eine Hardware-GPU-Messung war nicht möglich, weil die VM kein Grafikgerät hat; sie wurde nicht durch Softwarewerte ersetzt oder hochgerechnet.
- Die erste Fassung der Minimiert-Messung wartete auf ein `requestAnimationFrame`, das im minimierten Fenster nicht geliefert wird; der Helfer hat nun ein Zeitlimit und einen definierten Abbruch.
- Die erste Provider-Ebenen-Messung übergab das Argument an `app.evaluate` an der falschen Stelle; korrigiert durch `(_electron, count) => globalThis.qaConcurrent(count)`.

## Fehler und Lösungen

- `npm test` (Basislauf auf `144d061` vor Beginn der QA-Arbeiten): 777 bestanden, 1 fehlgeschlagen, 5 übersprungen in 85 Dateien (ca. 117 s). Fehler: `tests/graph-texts.test.ts > liefert nur Texte, die der Graph selbst zeigt`, `TypeError` beim SQLite-Parameterbinden in `core/graph.ts:52`. Ursache nicht in diesem Auftrag untersucht; Test weder entfernt noch abgeschwächt. Nachweis: Der Fehler tritt auf `main@144d061` ohne QA-Änderungen auf. Auf dem Branchkopf `8b316c2` mit der J11d-Integration wurde die vollständige Suite nicht erneut ausgeführt; die QA-Dateien sind nicht Teil von `npm test`. Claude 1 sollte den Gesamtlauf auf dem integrierten Stand fahren.
- `npm run build` auf der Arbeitsbasis `144d061` und erneut auf dem Branchkopf `8b316c2` (mit J11d) erfolgreich; die QA-Skripte sind reine Node-/Playwright-Testdateien und nicht Teil des Builds. Ein kurzer QA05-Rauchlauf (1 Zyklus) auf dem Branchkopf bestätigte `search.rows: 25` und 0 Restprozesse.
- `node --check tests/qa/*.mjs tests/qa/*.cjs` erfolgreich (nach den Abschlusskorrekturen wiederholt).
- Keine Produktivdatei geändert. `git diff 8b316c2..HEAD` enthält ausschließlich die 14 QA-Dateien unter `tests/qa/` und `docs/uebergaben/QA-PERFORMANCE.md`; die J11d-Integration ist bereits in `8b316c2` enthalten (Abzweig von `main`). Die QA-Commits selbst sind `179e1c2..e5f071a` sowie die Branchbasis- und die Abschlusskorrektur.

## Gemeinsame Änderungen

keine an Produktivcode, Schema, IPC, Sicherheit oder Abhängigkeiten. Neue Testdateien unter `tests/qa/` (gemeinsame Helfer, Offline-Host, Start-Instrumentierung, fünf Messskripte, verdichtete Ergebnisdateien) und dieser Bericht. Keine zentralen Dokumente (`FREEBUFF.md`, `HANDOVER.md`, `ROADMAP.md`, `FREIGABEMATRIX.md`) geändert; die Statusübernahme bleibt bei Claude 1.

## Sicherheit

Keine neuen Kanäle, Rechte oder Grenzen in der Anwendung. Die Testskripte starten Electron mit temporären Profilen und `--no-sandbox` ausschließlich im Testlauf; der Offline-Host verhindert Modellaufrufe. Keine Zugangsdaten, keine echten Benutzerprofile, keine kostenpflichtigen Dienste, keine Veröffentlichung. QA04 hat den Branch `codex/n05-startseite` nur gelesen und exportiert.

## Tests

| Prüfung | Plattform | Ergebnis |
|---|---|---|
| `npm run build` | Linux-Test-VM, Arbeitsbasis `144d061` und Branchkopf `8b316c2` (J11d) | bestanden |
| `npm test` (Basislauf) | Linux-Test-VM, `144d061` vor QA-Änderungen | 777 bestanden, 1 fehlgeschlagen, 5 übersprungen; Fehler `tests/graph-texts.test.ts` / `core/graph.ts:52` |
| QA05-Kurzcheck (1 Zyklus) | Linux-Test-VM, Branchkopf `8b316c2`, Offline-Host | bestanden; `search.rows: 25`, 0 Restprozesse |
| QA01 `node tests/qa/startup.mjs` | Linux-Test-VM, Xvfb, Software-Rendering | 8 Läufe (1 kalt, 5 warm, 2 synthetisch), keine Seitenfehler |
| QA02 `node tests/qa/resources.mjs` | Linux-Test-VM, Xvfb, Software-Rendering | 3 Phasen × 20 s (20/20/19 Proben), keine Seitenfehler |
| QA03 `node tests/qa/parallel.mjs` | Linux-Test-VM, Offline-Host | 4 Queue-Stufen + 4 Provider-Stufen, keine Seitenfehler |
| QA04 `node tests/qa/planet.mjs` | Linux-Test-VM, Software-Rendering, `codex/n05-startseite@133ce03` | 3 Phasen × 15 s (aktiv/pausiert/aktiv), keine Seitenfehler |
| QA05 `node tests/qa/background.mjs` | Linux-Test-VM, Offline-Host | 15 Zyklen, 6 Sucheläufe, 0 Restprozesse, keine Seitenfehler |

Nicht durchgeführt: Windows- und macOS-Messungen, echte GPU-Messungen, echte CLI-/Modellaufrufe, Obsidian-Synchronisationslauf, Messung der Windows-Aufgabenplanung, vollständige Testsuite und vollständige Neumessungen auf dem Branchkopf `8b316c2` (J11d).

## Offen

- Plattformwerte für Windows, macOS Intel, macOS Apple Silicon und echte GPU fehlen; die Linux-Softwarewerte sind keine Obergrenze für alle Systeme.
- Startkosten und Prozessaufkommen der echten Anbieterprüfung mit installierten CLIs (Codex, Claude, lokale Dienste) sind unbekannt.
- Reale Speicher-/CPU-Last von 8 externen Agentenprozessen ist unbekannt; die Provider-Messung nutzte Zeitgeber.
- PSS-Zwischenwachstum während schneller Ansichtswechsel und der zusätzliche PipeWrap nach Ergebnis-Suche benötigen eine längere Wiederholungsmessung; aktuell kein unbegrenztes Leck nachgewiesen.
- Windows-Aufgabenfenster und Ursache des Aufblitzens liegen bei Freebuff 1 (L07a, `freebuff/l07a-terminal@2b94d1e`); QA05 hat sie nicht verändert.
- Basis-Testfehler `tests/graph-texts.test.ts` ist offen und nicht durch diesen Branch verursacht.
- Die vollständige Testsuite auf dem Branchkopf `8b316c2` (J11d aus `main`) wurde nicht erneut ausgeführt; die Messläufe nutzten den Build von `144d061`. Der Branchkopf wurde gebaut und mit einem QA05-Kurzcheck geprüft.
- Obsidian-Vault war in der Testumgebung nicht erreichbar; dieser Bericht steht auf GitHub für die automatische Synchronisierung bereit.

## Übergaben

- **Claude 1:** Integration von `freebuff/qa-performance` (nur Tests/Doku, erwartbar konfliktfrei); Übernahme der Prioritäten und des Basis-Testfehlers in die Freigabematrix; keine zentralen Dokumente in diesem Branch geändert.
- **Claude 1.1:** QA04-Befunde und Optimierungen für `codex/n05-startseite`: Pause bei Minimierung/Verdeckung, Rasterkosten senken, GPU-Test auf Windows/macOS nachholen.
- **Freebuff 1:** QA05 bestätigt keine wachsenden Ressourcen in der App; Windows-Aufgaben `NEXUS-Obsidian-Chats` und `NEXUS-Obsidian-GitHub` (beide 15 Minuten, PowerShell versteckt) und L07a bleiben bei Freebuff 1. Keine Überschneidung mit den QA-Dateien.
- **Claude 1 / M05-Umfeld:** Queue-Grenze 4 und Lane-Serialisierung direkter Aufträge bei der Planung von 8-fach-Parallelität berücksichtigen.
- **Freigabe:** Die QA-Skripte eignen sich für manuelle Wiederholungsmessungen mit X11 und einem gepflegten synthetischen Profil; sie sind nicht in `npm test` eingebunden.
