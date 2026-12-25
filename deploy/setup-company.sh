#!/usr/bin/env sh
# Interactive helper for one self-hosted company. DNS and HTTPS are configured by the server operator.
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
printf 'Company short name (lowercase letters, numbers and dashes, e.g. acme): '
IFS= read -r name
printf 'Local app port (e.g. 3001): '
IFS= read -r port
printf 'Public HTTPS address (e.g. https://hr.example.com; leave blank for local only): '
IFS= read -r url
printf 'Start the Docker stack now? [y/N]: '
IFS= read -r start
if [ -n "$url" ]; then
  if [ "$start" = y ] || [ "$start" = Y ]; then
    exec sh "$ROOT/deploy/new-tenant.sh" "$name" "$port" --public-url "$url" --start
  fi
  exec sh "$ROOT/deploy/new-tenant.sh" "$name" "$port" --public-url "$url"
fi
if [ "$start" = y ] || [ "$start" = Y ]; then
  exec sh "$ROOT/deploy/new-tenant.sh" "$name" "$port" --start
fi
exec sh "$ROOT/deploy/new-tenant.sh" "$name" "$port"
