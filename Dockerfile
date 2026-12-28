# One image for web, worker and migrate (ADR-001); Compose picks the command.
# Full node_modules rather than Next's standalone output: pino loads its
# transports by name at runtime, which file tracing can't see, and the worker
# runs TypeScript through tsx.
# Pinned by digest: a tag can change upstream with nothing in our diff. Bump with
# `docker buildx imagetools inspect node:24-slim`.
FROM node:24-slim@sha256:c86ecead9e55a5210ac1727de38a4ca840bf03dcaf34dc9749addbf383b1920c AS base
# xmllint validates SRI XML against the XSD from Milestone 3.
RUN apt-get update \
  && apt-get install -y --no-install-recommends libxml2-utils \
  && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /app

# Manifests only, so dependency layers survive source changes.
FROM base AS manifests
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/config/package.json packages/config/
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
COPY packages/ui/package.json packages/ui/
COPY tests/integration/package.json tests/integration/

# pnpm's store and metadata cache live in BuildKit cache mounts, outside every layer: they were
# 760 MB and 430 MB of the image, never read after install, and the mounts keep rebuilds fast.
FROM manifests AS build
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
  --mount=type=cache,id=pnpm-cache,target=/root/.cache/pnpm \
  pnpm install --frozen-lockfile
COPY . .
# The commit as Next's deployment id: a page from an earlier build reloads instead of calling a
# server action this one lacks. Empty when built without it, which turns it off.
ARG SENTRY_RELEASE=""
# Next's build cache speeds the next build, never `next start`.
RUN NEXT_DEPLOYMENT_ID="$SENTRY_RELEASE" pnpm --filter @comprobify/web build && rm -rf apps/web/.next/cache

FROM manifests AS runtime
ENV NODE_ENV=production
# The commit, so Sentry can tell which release an error came from; empty when built without it.
ARG SENTRY_RELEASE=""
ENV SENTRY_RELEASE=$SENTRY_RELEASE
# Only what web and worker run, with their workspace packages: not the docs site's wrangler or the
# test packages.
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
  --mount=type=cache,id=pnpm-cache,target=/root/.cache/pnpm \
  pnpm install --frozen-lockfile --prod --filter '@comprobify/web...' --filter '@comprobify/worker...'
COPY . .
# Owned as copied: a chown in its own step stores the whole build a second time.
COPY --from=build --chown=node:node /app/apps/web/.next apps/web/.next
USER node
EXPOSE 3000
WORKDIR /app/apps/web
CMD ["node_modules/.bin/next", "start"]
