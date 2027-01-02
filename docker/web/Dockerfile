# Multi-stage Dockerfile for Next.js app in pnpm monorepo
FROM node:26-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME/bin:$PNPM_HOME:$PATH"
RUN npm install -g pnpm@11.5.2

FROM base AS builder
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Install repo-pinned turbo version for deterministic pruning
RUN pnpm add -g turbo@2.11.10

# Copy monorepo files
COPY . .

# Prune unnecessary workspaces for web
RUN turbo prune @repo/web --docker

FROM base AS installer
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Copy locked dependencies and prune output
COPY --from=builder /app/out/json/ .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile

# Copy full pruned source, OpenAPI spec for client type generation, and build
COPY --from=builder /app/out/full/ .
COPY --from=builder /app/apps/api/openapi.json ./apps/api/openapi.json
ENV NEXT_TELEMETRY_DISABLED=1
ENV BUILD_STANDALONE=true
RUN pnpm --filter @repo/api-client generate:client && \
    mkdir -p /app/apps/web/public && \
    pnpm --filter @repo/web... run --if-present build

FROM node:26-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME="0.0.0.0"

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

COPY --from=installer --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=installer --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=installer --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public

USER nextjs

EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=3 \
    CMD ["node", "-e", "require('http').get('http://127.0.0.1:3000', (res) => { process.exit(res.statusCode < 400 ? 0 : 1); }).on('error', () => process.exit(1));"]

CMD ["node", "apps/web/server.js"]
