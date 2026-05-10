# syntax=docker/dockerfile:1.7

# Multi-stage build for Next.js 16 + Prisma 7 + Node 22.
# Final image is the `standalone` output (~250 MB) — sharply smaller than
# copying full node_modules. Layers are ordered so dependency installs
# cache across source-only edits.

# ─── 1. deps ────────────────────────────────────────────────────────────────
FROM node:22-alpine AS deps
WORKDIR /app

# libc6-compat: needed by some native deps (sharp, prisma) on Alpine.
RUN apk add --no-cache libc6-compat

COPY package.json package-lock.json* ./
# `@pbe/react-yandex-maps` peer-pins React 18; we ship React 19 (compatible).
# `--legacy-peer-deps` lets npm install resolve as it would on npm 6.
RUN npm ci --no-audit --no-fund --legacy-peer-deps

# ─── 2. build ───────────────────────────────────────────────────────────────
FROM node:22-alpine AS builder
WORKDIR /app
RUN apk add --no-cache libc6-compat openssl

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Prisma client must be generated before `next build` because server code
# imports `@/generated/prisma/client`. Schema lives in `prisma/`.
RUN npx prisma generate

ENV NEXT_TELEMETRY_DISABLED=1
# Next.js page-data collection instantiates Prisma client during build;
# real DATABASE_URL comes from .env at runtime. Placeholder must be a
# syntactically valid postgres URL — Prisma parses but doesn't connect.
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build?schema=public
ENV DIRECT_URL=postgresql://build:build@localhost:5432/build?schema=public

# NEXT_PUBLIC_* must be present at build time so Next can inline them into
# the client bundle. compose passes them via build.args.
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_DEFAULT_LOCALE
ARG NEXT_PUBLIC_DEFAULT_CURRENCY
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY
ARG NEXT_PUBLIC_YANDEX_MAPS_KEY
ARG NEXT_PUBLIC_YANDEX_METRICA_ID
ARG NEXT_PUBLIC_DADATA_TOKEN
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_DEFAULT_LOCALE=$NEXT_PUBLIC_DEFAULT_LOCALE \
    NEXT_PUBLIC_DEFAULT_CURRENCY=$NEXT_PUBLIC_DEFAULT_CURRENCY \
    NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY \
    NEXT_PUBLIC_YANDEX_MAPS_KEY=$NEXT_PUBLIC_YANDEX_MAPS_KEY \
    NEXT_PUBLIC_YANDEX_METRICA_ID=$NEXT_PUBLIC_YANDEX_METRICA_ID \
    NEXT_PUBLIC_DADATA_TOKEN=$NEXT_PUBLIC_DADATA_TOKEN

RUN npm run build

# ─── 3. runner ──────────────────────────────────────────────────────────────
FROM node:22-alpine AS runner
WORKDIR /app
RUN apk add --no-cache openssl

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Non-root user — defence-in-depth if the app process is compromised.
RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001

# Standalone output: ships only the files needed at runtime + a thin
# server.js. `public/` and `.next/static/` are not included automatically.
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

# Prisma 7 generates the client into `src/generated/prisma`; the standalone
# output's tracer picks it up automatically into `.next/standalone`. No
# extra copies needed — schema.prisma + db push live in the `tools` stage.

USER nextjs
EXPOSE 3000

# Standalone ships its own `server.js` at the project root.
CMD ["node", "server.js"]

# ─── 4. tools (db push, seed scripts) ──────────────────────────────────────
# Full source tree + dev deps so the migrator service in compose can run
# `prisma db push` and `tsx scripts/*.ts`. Used as a one-shot:
#   docker compose -f docker-compose.prod.yml run --rm migrate
FROM node:22-alpine AS tools
WORKDIR /app
RUN apk add --no-cache libc6-compat openssl
COPY --from=builder /app /app
CMD ["sh"]
