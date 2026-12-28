# NEXUS auf einem Hostinger-VPS

Vorgesehen für einen neuen, dedizierten Linux-x64-VPS mit Ubuntu und systemd. Das Paket benötigt weder GitHub-Zugang noch ein Desktop-Profil. Der Installer verwendet feste Pfade und ist nur für die erste Einrichtung bestimmt.

Die Einrichtung ist in zwei Schritte geteilt. Zunächst läuft die Anwendung ausschließlich auf dem Server. Erst ein eigener Befehl startet den HTTPS-Dienst.

## Vor der Buchung

Für den Test wurden Ubuntu 26.04 unter WSL und x86_64 verwendet. Bei Hostinger einen [VPS mit Linux ohne zusätzliches Panel](https://www.hostinger.com/support/1583571-what-are-the-available-operating-systems-for-vps-at-hostinger/) vorsehen. Keine Domain ist im Paket enthalten. Erst den tatsächlichen Bedarf und die laufenden Kosten prüfen. Der Server verarbeitet Text und führt keine Modelle aus. Desktop und Server müssen denselben Team-Datenvertrag verwenden.

## Paket bauen und testen

Im NEXUS-Repository mit Node 26 nach `npm ci` die folgenden Befehle ausführen.

```sh
npm run build
node deploy/team/build.mjs
```

In `release/team` liegen das Archiv und die Prüfsumme. Nur diese beiden Dateien übertragen. Der Server braucht keinen Zugriff auf GitHub, eure Desktop-Profile oder die privaten Modellkonten. Der Installer lädt Node 26.15.1 und Caddy 2.11.9 aus der npm-Registry und den öffentlichen Caddy-Releases. Die SHA-256-Werte sind in `runtime.sh` festgelegt. Vor einer produktiven Einrichtung die Versionen erneut auf erforderliche Updates prüfen.

Auf einem Linux-x64-Rechner die Prüfsumme mit einer vertrauenswürdigen Kopie vergleichen, das Paket in einen neuen Ordner entpacken und als normaler Benutzer testen. Die Probe erfordert bash, curl, tar, OpenSSL, systemd-analyze, sha256sum und freie lokale Ports 19371 und 19443.

```sh
sha256sum -c NEXUS-Team-Linux-x64.tar.gz.sha256
tar -xzf NEXUS-Team-Linux-x64.tar.gz
cd nexus-team
bash smoke.sh
```

Der Test verwendet Wegwerfdaten, ein kurzlebiges lokales Zertifikat und ausschließlich 127.0.0.1. Die Testdateien werden beim Beenden entfernt. Die Prüfung umfasst zwei Konten, eine Nachricht, eine Wiederherstellung und die Ablehnung von Zugriffen ohne gültige Anmeldung. Sie führt keine systemweite Installation durch.

## Erstinstallation auf einem neuen VPS

1. SSH-Zugang zuerst prüfen. In der [Hostinger-Firewall](https://www.hostinger.com/support/4805502-how-to-set-up-a-firewall-at-vps/) den tatsächlichen SSH-Port für eure Verwaltungsadresse erreichbar halten. Port 3971 bleibt privat. Bestehende Dienste und Daten niemals mit dieser Erstinstallation ersetzen.
2. Einen eigenen DNS-Namen wie `team.example.org` auf die VPS-Adresse zeigen lassen. Den Beispielnamen im Befehl ersetzen. Zwei verschiedene Anzeigenamen wählen. Den Befehl im entpackten Ordner ausführen.

```sh
sudo bash install.sh team.example.org "Unser Team" "Umut" "Bruder"
sudo systemctl status nexus-team.service nexus-backup.timer
curl -fsS http://127.0.0.1:3971/healthz
```

3. Der Installer richtet zwei Dienstkonten, `/opt/nexus-team`, `/var/lib/nexus-team` und systemd-Dienste ein. Er stoppt bei vorhandenen Zielpfaden, Konten oder belegten Ports. Bei einer unterbrochenen Installation zuerst die Ursache und den Teilstand prüfen. Es gibt keinen automatischen Rollback. Die beiden Schlüssel liegen unter `/var/lib/nexus-team/data/nexus-access-1.key` für den Inhaber und `nexus-access-2.key` für das Mitglied. Über einen vertraulichen Weg getrennt übergeben und nach der Übernahme sicher verwahren. Keine Schlüssel in Chat, Git oder Screenshots.
4. Vor öffentlicher Freigabe den Host aktualisieren, Sicherungen außerhalb des VPS einrichten, Zugriffsraten begrenzen und die gültige DNS-Auflösung prüfen. Für [Caddys automatisches HTTPS](https://caddyserver.com/docs/automatic-https) TCP 80 und 443 erreichbar machen. Der Installer ändert keine Firewall-Regeln. Danach ausdrücklich freischalten.

```sh
sudo systemctl enable --now nexus-edge.service
sudo systemctl status nexus-edge.service
curl -sS -o /dev/null -w '%{http_code}\n' -H 'Content-Type: application/json' --data '{}' https://team.example.org/v1/team
```

5. Erwartet wird 401 ohne Schlüssel. Der öffentliche Aufruf von `/healthz` muss 404 ergeben. In NEXUS unter **Kontext → Teambereich** nur die Basisadresse und den jeweils eigenen Schlüssel eintragen. Testnachricht schreiben, auf dem zweiten Gerät abgleichen und anschließend einen gleichzeitigen Änderungsversuch prüfen. Bei Problemen schließt `sudo systemctl disable --now nexus-edge.service` den HTTPS-Zugang. Der interne Dienst bleibt aktiv.

## Betrieb

Der [Reverse-Proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy) leitet nur POST auf `/v1/team` weiter. Die [Anfragegröße](https://caddyserver.com/docs/caddyfile/directives/request_body) ist begrenzt. Der Server akzeptiert pro weitergeleiteter IP-Adresse höchstens 120 API-Anfragen je festem Minutenfenster. Personen mit gemeinsamer Internetadresse teilen dieses Kontingent. Keine ungeprüften Proxy-Header an den Dienst weiterreichen. Der Dienst erzeugt bei der Installation eine Sicherung und danach täglich um 03:15 UTC eine weitere unter `/var/lib/nexus-team/backups`. Sicherungen werden nicht automatisch gelöscht. Speicherplatz und erfolgreiche externe Kopien überwachen. Die Sicherung auf demselben VPS schützt nicht vor dessen Ausfall.

Die Wartungsbefehle in [TEAMBEREICH.md](TEAMBEREICH.md) mit `sudo -u nexus-team /opt/nexus-team/bin/node /opt/nexus-team/dist/core/team-maintenance.js` und absoluten Pfaden ausführen. Für die Wiederherstellung ein neues Verzeichnis wählen. Die Probe ersetzt keine Daten im aktiven Verzeichnis.
