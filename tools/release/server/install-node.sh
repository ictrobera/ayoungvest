#!/usr/bin/env bash
# Installs (or updates) Node.js in ~/node24 on Yegara (PP1.14-Y8, D-679): the server ships no
# Node.js, so we keep our own, from nodejs.org, checked against its published SHA-256. Also lays
# out ~/nodevenv/ayoungvest-api/24/bin/activate, where activate.sh, cron-tick.sh and backup.sh look
# for Setup Node.js App's environment. Run over SSH; then restart the API (activate.sh does).
#   bash install-node.sh [version]        e.g. bash install-node.sh v24.24.0 (default: latest 24.x)
set -euo pipefail
version="${1:-}"
if [ -z "$version" ]; then
  version="$(curl -fsS --max-time 30 https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt |
    sed -n 's/.*node-\(v24\.[0-9.]*\)-linux-x64\.tar\.gz$/\1/p' | head -1)"
fi
[[ "$version" =~ ^v24\.[0-9]+\.[0-9]+$ ]] || { echo "install-node: not a Node.js 24 version: $version" >&2; exit 1; }
file="node-${version}-linux-x64.tar.gz" # .tar.gz: the server has no xz
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
sum="$(curl -fsS --max-time 30 "https://nodejs.org/dist/${version}/SHASUMS256.txt" | grep " ${file}\$")"
curl -fsS --retry 3 --max-time 300 -o "$tmp/$file" "https://nodejs.org/dist/${version}/${file}"
( cd "$tmp" && echo "$sum" | sha256sum -c - )
mkdir -p "$tmp/node" && tar -xzf "$tmp/$file" -C "$tmp/node" --strip-components=1
rm -rf "$HOME/node24.prev"
[ -d "$HOME/node24" ] && mv "$HOME/node24" "$HOME/node24.prev"
mv "$tmp/node" "$HOME/node24"
mkdir -p "$HOME/nodevenv/ayoungvest-api/24/bin"
cat > "$HOME/nodevenv/ayoungvest-api/24/bin/activate" <<'SHIM'
# Node.js 24 for AyoungVest (D-679): ~/node24, where Setup Node.js App would have put its own.
export PATH="$HOME/node24/bin:$PATH"
SHIM
echo "install-node: $("$HOME/node24/bin/node" -v) in ~/node24 (previous kept in ~/node24.prev)"
