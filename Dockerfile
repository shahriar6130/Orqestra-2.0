# Orqestra production image. Multi-stage, non-root.
# next.config.ts does not set `output: "standalone"` (owned by Person A), so this image copies the
# built .next folder and node_modules and runs `next start`. If standalone output is enabled later,
# the runner stage can shrink to .next/standalone + .next/static + public.
# Build:  docker build -t orqestra .
# The build needs placeholder values for the variables that src/env.ts validates; real values are
# supplied at run time (see docs/deploy.md).

ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
# npm ci runs the postinstall `prisma generate`; prisma.config.ts imports this file.
COPY src/server/database-config.ts ./src/server/database-config.ts
RUN npm ci

FROM node:${NODE_VERSION}-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build \
    AUTH_SECRET=build-time-secret-build-time-secret-00 \
    CRON_SECRET=build-time-cron-secret-abcdefgh \
    APP_URL=http://localhost:3000 \
    npm run build

FROM node:${NODE_VERSION}-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    STORAGE_DIR=/data/storage
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system --gid 1001 orqestra \
    && useradd --system --uid 1001 --gid orqestra --home /app orqestra \
    && mkdir -p /data/storage && chown -R orqestra:orqestra /data
COPY --from=build --chown=orqestra:orqestra /app/package.json /app/package-lock.json ./
COPY --from=build --chown=orqestra:orqestra /app/node_modules ./node_modules
COPY --from=build --chown=orqestra:orqestra /app/.next ./.next
COPY --from=build --chown=orqestra:orqestra /app/public ./public
COPY --from=build --chown=orqestra:orqestra /app/next.config.ts ./next.config.ts
COPY --from=build --chown=orqestra:orqestra /app/prisma ./prisma
COPY --from=build --chown=orqestra:orqestra /app/prisma.config.ts ./prisma.config.ts
COPY --from=build --chown=orqestra:orqestra /app/tsconfig.json ./tsconfig.json
# The documented mail-outbox and password-reset commands run scripts from this directory.
COPY --from=build --chown=orqestra:orqestra /app/scripts ./scripts
# Prisma configuration and the documented optional seed command import application source.
COPY --from=build --chown=orqestra:orqestra /app/src ./src
# The model card reads the newest evaluation results at request time.
COPY --from=build --chown=orqestra:orqestra /app/evals/results ./evals/results
VOLUME ["/data/storage"]
USER orqestra
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["npx", "next", "start", "-H", "0.0.0.0", "-p", "3000"]
