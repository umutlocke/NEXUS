#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
[[ $EUID -eq 0 && $# -eq 4 ]] || { echo 'sudo bash install.sh team.example.org Teamname Inhaber Mitglied'; exit 1; }
host=$1
[[ $host =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$ ]] || { echo 'DNS-Namen prüfen.'; exit 1; }
[[ $2 && $3 && $4 && ${3,,} != "${4,,}" ]] || exit 1
for tool in systemctl useradd runuser tar sha256sum curl ss; do command -v "$tool" >/dev/null; done
for path in /opt/nexus-team /var/lib/nexus-team /var/lib/nexus-edge /etc/nexus-team-host /etc/systemd/system/nexus-{edge.service,team.service,backup.service,backup.timer}; do
  if [[ -e "$path" || -L "$path" ]]; then echo "Bereits vorhanden $path"; exit 1; fi
done
for name in nexus-team nexus-edge; do
  if getent passwd "$name" >/dev/null || getent group "$name" >/dev/null; then echo "Konto bereits vorhanden $name"; exit 1; fi
done
sockets=$(ss -H -ltn 'sport = :80 or sport = :443 or sport = :3971')
if [[ -n $sockets ]]; then echo 'Port belegt. Einrichtung abgebrochen.'; exit 1; fi
app=/opt/nexus-team
data=/var/lib/nexus-team
install -d -m 755 "$app"
bash runtime.sh "$app/bin"
cp -R dist node_modules Caddyfile "$app/"
chmod -R a+rX,go-w "$app"
NEXUS_HOST=$host "$app/bin/caddy" validate --config "$app/Caddyfile" --adapter caddyfile
for name in nexus-team nexus-edge; do
 useradd --system --user-group --no-create-home --home-dir "/var/lib/$name" --shell /usr/sbin/nologin "$name"
done
install -d -m 700 -o nexus-team -g nexus-team "$data" "$data/backups"
printf 'NEXUS_HOST=%s\n' "$host" > /etc/nexus-team-host
(cd "$app" && runuser -u nexus-team -- "$app/bin/node" "$app/dist/core/team-server.js" init "$data/data" "$2" "$3" "$4")
for file in nexus-team.service nexus-edge.service nexus-backup.service nexus-backup.timer; do
 install -m 644 "$file" "/etc/systemd/system/$file"
done
systemctl daemon-reload
systemctl enable --now nexus-team.service
curl -fsS --retry-connrefused --retry 5 http://127.0.0.1:3971/healthz
systemctl start nexus-backup.service
systemctl enable --now nexus-backup.timer
echo 'Lokaler Dienst und Sicherung bereit. HTTPS bleibt bis zur gesonderten Freigabe aus.'
