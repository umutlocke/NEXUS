#!/usr/bin/env bash
set -euo pipefail
umask 077
test "$(uname -m)" = x86_64 || { echo "Nur Linux x64"; exit 1; }
dest=$1
mkdir "$dest"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
nodefile=node-linux-x64-26.15.1.tgz
if [[ -n ${2:-} ]]; then
  cp "$2/$nodefile" "$work/node.tgz"
  cp "$2/caddy.tgz" "$work/caddy.tgz"
else
  curl -fsSL --proto '=https' --proto-redir '=https' "https://registry.npmjs.org/node-linux-x64/-/$nodefile" -o "$work/node.tgz"
  curl -fsSL --proto '=https' --proto-redir '=https' https://github.com/caddyserver/caddy/releases/download/v2.11.9/caddy_2.11.9_linux_amd64.tar.gz -o "$work/caddy.tgz"
fi
(
  cd "$work"
  echo '0a2a8cf5423a174f6b6832fcfae65de4b15e2d332a35f1e79891205103406807  node.tgz' | sha256sum -c -
  echo '5b8cb7faf8726a2028ad96a66e54e6e81e8f361bc6175e5d22bbd997cc5177fb  caddy.tgz' | sha256sum -c -
  tar -xzf node.tgz package/bin/node
  tar -xzf caddy.tgz caddy
)
install -m 755 "$work/package/bin/node" "$dest/node"
install -m 755 "$work/caddy" "$dest/caddy"
chmod 755 "$dest"
"$dest/node" -v
"$dest/caddy" version
