#!/usr/bin/env bash
# Deploy the static site to https://sirah.elwazir.org (self-hosted Caddy on TrueNAS).
set -euo pipefail
cd "$(dirname "$0")/.."

SLUG=sirah
REMOTE=admin@ssh.elwazir.org
DEST=/mnt/ZFS/elwazir-apps/www/$SLUG
SSH_CMD='ssh -o ProxyCommand="cloudflared access ssh --hostname %h"'

OUT=$(mktemp -d)
chmod 755 "$OUT"  # mktemp is 700; the web server must be able to read it
trap 'rm -rf "$OUT"' EXIT

# Runtime files only: no README, scripts, dotfiles or sources.
cp index.html manifest.json sw.js "$OUT"/
cp -R assets audio css data icons js "$OUT"/
find "$OUT" -name '.*' -exec rm -rf {} +

[ -f "$OUT/index.html" ] || { echo "index.html missing; refusing to deploy" >&2; exit 1; }

eval "$SSH_CMD" "$REMOTE" "mkdir -p '$DEST'"
rsync -az --delete -e "$SSH_CMD" "$OUT"/ "$REMOTE:$DEST/"
echo "Deployed to https://$SLUG.elwazir.org/"
