#!/usr/bin/env bash
# Deploy the static site to https://sirah.elwazir.org (self-hosted Caddy on TrueNAS).
set -euo pipefail
cd "$(dirname "$0")/.."

SLUG=sirah
REMOTE=ssh.elwazir.org
DEST=/mnt/ZFS/elwazir-apps/www/$SLUG

OUT=$(mktemp -d)
trap 'rm -rf "$OUT"' EXIT

# Runtime files only: no README, scripts, dotfiles or sources.
cp index.html manifest.json sw.js "$OUT"/
cp -R assets audio css data icons js "$OUT"/
find "$OUT" -name '.*' -exec rm -rf {} +

[ -f "$OUT/index.html" ] || { echo "index.html missing; refusing to deploy" >&2; exit 1; }

# mktemp is 0700 and macOS rsync has no --chmod: make everything world-readable for Caddy.
chmod -R u=rwX,go=rX "$OUT"
# Refuse symlinks: they could point outside the staged tree once on the server.
links=$(find "$OUT" -type l)
[ -z "$links" ] || { echo "symlinks in staged output; refusing to deploy:" >&2; echo "$links" >&2; exit 1; }

ssh "$REMOTE" "mkdir -p '$DEST'"
rsync -az --safe-links --delete-excluded --delete -e ssh "$OUT"/ "$REMOTE:$DEST/"
echo "Deployed to https://$SLUG.elwazir.org/"
