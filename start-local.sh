#!/usr/bin/env sh
# Run from the extracted download; Docker Desktop supplies the app and PostgreSQL.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
DIR="$ROOT/tenants/local"
PORT=${ORQESTRA_PORT:-3000}
command -v docker >/dev/null 2>&1 || { echo 'Install and start Docker Desktop first: https://www.docker.com/products/docker-desktop/' >&2; exit 1; }
docker compose version >/dev/null 2>&1 || { echo 'Docker Compose is required. Install Docker Desktop with Compose.' >&2; exit 1; }
docker info >/dev/null 2>&1 || { echo 'Docker is not running. Start Docker Desktop and try again.' >&2; exit 1; }
if [ ! -e "$DIR" ]; then
  command -v openssl >/dev/null 2>&1 || { echo 'OpenSSL is required to create setup secrets.' >&2; exit 1; }
  sh "$ROOT/deploy/new-tenant.sh" local "$PORT"
  # Different extracted copies must not share the same database with different secrets.
  PROJECT_SUFFIX=$(printf '%s' "$ROOT" | openssl dgst -sha256 | awk '{print substr($NF, 1, 12)}')
  umask 077
  sed "s/^COMPOSE_PROJECT_NAME=.*/COMPOSE_PROJECT_NAME=orqestra-local-$PROJECT_SUFFIX/" "$DIR/.env" > "$DIR/.env.tmp"
  mv "$DIR/.env.tmp" "$DIR/.env"
  # Local demos must not expose the app to the rest of the network.
  sed "s/\"$PORT:3000\"/\"127.0.0.1:$PORT:3000\"/" "$DIR/docker-compose.yml" > "$DIR/docker-compose.local.yml"
fi
if [ ! -f "$DIR/.env" ] || [ ! -f "$DIR/docker-compose.local.yml" ]; then
  echo "The existing local setup is incomplete: $DIR. Preserve it and contact your administrator." >&2
  exit 1
fi
APP_URL=$(sed -n 's/^APP_URL=//p' "$DIR/.env")
echo 'Starting Orqestra and PostgreSQL. The first build can take several minutes.'
docker compose --project-directory "$ROOT" -f "$DIR/docker-compose.local.yml" --env-file "$DIR/.env" up -d --build
echo "Open $APP_URL/setup to set up your company."
echo "Your private setup key is in $DIR/.env (the SETUP_KEY line)."
echo 'Keep the extracted folder: it contains your configuration for future starts.'
echo 'Localhost links work only on this computer. Configure a public HTTPS address for candidates.'
if command -v open >/dev/null 2>&1; then open "$APP_URL/setup" || true; fi
