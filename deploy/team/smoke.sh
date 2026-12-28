#!/usr/bin/env bash
set -euo pipefail
umask 077
base=$(pwd)
work=$(mktemp -d)
api=''
edge=''
stop(){
 if [[ -n $api ]]; then kill "$api" 2>/dev/null || true; wait "$api" || true; fi
 if [[ -n $edge ]]; then kill "$edge" 2>/dev/null || true; wait "$edge" || true; fi
 rm -rf -- "$work"
}
trap stop EXIT
export HOME=$work
bash runtime.sh "$work/bin" "${1:-}"
export PATH="$work/bin:$PATH"
export NEXUS_HOST=team.example.org
caddy validate --config "$base/Caddyfile" --adapter caddyfile
cd "$work"
for file in "$base"/*.service "$base"/*.timer; do sed "s|/opt/nexus-team/bin|$work/bin|g" "$file" > "$(basename "$file")"; done
systemd-analyze verify --man=no ./*.service ./*.timer
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=localhost' -addext 'subjectAltName=IP:127.0.0.1' -keyout tls.key -out tls.crt 2>/dev/null
export NODE_EXTRA_CA_CERTS="$work/tls.crt"
export NEXUS_HOST=https://127.0.0.1:19443
export PORT=19371
sed -e '/admin off/a\ auto_https off' -e '/NEXUS_HOST/a\ bind 127.0.0.1\n tls tls.crt tls.key' -e 's/:3971/:19371/g' "$base/Caddyfile" > Caddyfile
caddy run --config Caddyfile --adapter caddyfile >edge.log 2>&1 &
edge=$!
node "$base/dist/core/team-server.js" init data Test Ada Bob
start(){
 node "$base/dist/core/team-server.js" serve "$1" &
 api=$!
 for attempt in {1..40}; do
   if curl -fs "http://127.0.0.1:$PORT/healthz" >/dev/null; then break; fi
   sleep 0.1
 done
 curl -fsS "http://127.0.0.1:$PORT/healthz"
 kill -0 "$api" "$edge"
}
start data
node "$base/probe.mjs" "$NEXUS_HOST" data write
node "$base/dist/core/team-maintenance.js" backup data backup
node "$base/dist/core/team-maintenance.js" verify backup
node "$base/dist/core/team-maintenance.js" restore backup restored
kill "$api"
wait "$api"
api=''
start restored
node "$base/probe.mjs" "$NEXUS_HOST" restored read
