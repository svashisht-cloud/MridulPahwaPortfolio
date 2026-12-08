#!/usr/bin/env bash
# Runs before `npm run deploy` and `npm run upload`. Those builds prerender
# every page from the remote D1, so its schema must be current first.
# Read-only: it lists pending migrations and never applies or seeds anything.
set -euo pipefail
out="$(npx wrangler d1 migrations list DB --remote 2>&1)" || { echo "$out"; echo "Couldn't check the remote D1 migrations." >&2; exit 1; }
if ! grep -q "No migrations to apply" <<<"$out"; then
	echo "$out"
	echo "The remote D1 has migrations waiting. Apply them first: npx wrangler d1 migrations apply DB --remote" >&2
	exit 1
fi
echo "Remote D1 migrations are up to date."
