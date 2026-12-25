#!/usr/bin/env sh
# One customer, one stack (NFR-29). Owner: Person C.
#   deploy/new-tenant.sh <name> <port> [--public-url https://hr.example.com] [--start]
# Creates tenants/<name>/ with its own .env (fresh secrets) and a copy of docker-compose.yml.
# Each tenant gets its own database volume and storage volume, isolated by the compose project name.
set -eu
NAME="${1:?Usage: deploy/new-tenant.sh <name> <port> [--public-url https://hr.example.com] [--start]}"
PORT="${2:?Give the port the app should listen on, for example 3001}"
shift 2
PUBLIC_URL=""
START=0
while [ "$#" -gt 0 ]; do
  case "$1" in
    --start) START=1; shift ;;
    --public-url) [ "$#" -ge 2 ] || { echo "Give an HTTPS URL after --public-url" >&2; exit 1; }; PUBLIC_URL=$2; shift 2 ;;
    *) echo "Unknown option: $1" >&2; exit 1 ;;
  esac
done
case "$NAME" in *[!a-z0-9-]*|""|-*|*-) echo "Use lower-case letters, digits and interior dashes for the name" >&2; exit 1 ;; esac
case "$PORT" in *[!0-9]*|"") echo "Port must be a number between 1024 and 65535" >&2; exit 1 ;; esac
[ "${#PORT}" -le 5 ] && [ "$PORT" -ge 1024 ] && [ "$PORT" -le 65535 ] || { echo "Port must be a number between 1024 and 65535" >&2; exit 1; }
if [ -n "$PUBLIC_URL" ]; then
  PUBLIC_URL=$(printf '%s' "$PUBLIC_URL" | tr '[:upper:]' '[:lower:]' | sed 's:/$::')
  case "$PUBLIC_URL" in *[!a-z0-9:./-]*) echo "Public URL contains unsupported characters" >&2; exit 1 ;; esac
  # A hostname only: reject paths, credentials, ports, IP addresses and configuration injection.
  printf '%s\n' "$PUBLIC_URL" | grep -Eq '^https://([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])?$' || { echo "Use a public HTTPS origin such as https://hr.example.com, without a path or port" >&2; exit 1; }
  [ "${#PUBLIC_URL}" -le 253 ] || { echo "Public URL is too long" >&2; exit 1; }
fi
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIR="$ROOT/tenants/$NAME"
if [ -e "$DIR" ]; then echo "Tenant $NAME already exists: $DIR" >&2; exit 1; fi
umask 077
mkdir -p "$DIR"
if [ -n "$PUBLIC_URL" ]; then
  sed "s/\"3000:3000\"/\"127.0.0.1:$PORT:3000\"/" "$ROOT/docker-compose.yml" > "$DIR/docker-compose.yml"
  APP_URL=$PUBLIC_URL
  HOST=${PUBLIC_URL#https://}
  cat > "$DIR/Caddyfile" <<CADDY
$HOST {
  reverse_proxy 127.0.0.1:$PORT
}
CADDY
else
  sed "s/\"3000:3000\"/\"$PORT:3000\"/" "$ROOT/docker-compose.yml" > "$DIR/docker-compose.yml"
  APP_URL="http://localhost:$PORT"
fi
cat > "$DIR/.env" <<ENV
COMPOSE_PROJECT_NAME=orqestra-$NAME
POSTGRES_PASSWORD=$(openssl rand -hex 24)
AUTH_SECRET=$(openssl rand -hex 32)
CRON_SECRET=$(openssl rand -hex 24)
SETUP_KEY=$(openssl rand -hex 24)
APP_URL=$APP_URL
AI_PROVIDER=mock
ENV
echo "Created $DIR (app on port $PORT). Secrets are in $DIR/.env; keep that file private."
echo "Company setup: $APP_URL/setup"
echo "Candidate jobs: $APP_URL/jobs"
echo "The setup key is in $DIR/.env."
if [ -n "$PUBLIC_URL" ]; then
  echo "Point $HOST to this server and configure HTTPS using $DIR/Caddyfile (Caddy on the host)."
  echo "The public address will not work until DNS and the HTTPS proxy are configured."
fi
if [ "$START" -eq 1 ]; then
  # The build context stays the repository root, so every tenant runs the same code.
  docker compose --project-directory "$ROOT" -f "$DIR/docker-compose.yml" --env-file "$DIR/.env" up -d --build
fi
