FROM node:20-alpine AS base
WORKDIR /app
RUN corepack enable pnpm

# Dependencies stage
FROM base AS deps
COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml* ./
COPY packages/types/package.json ./packages/types/
COPY backend/package.json ./backend/
RUN pnpm install --frozen-lockfile --filter @docker-toolkit/backend --filter @docker-toolkit/types

# Build stage
FROM deps AS builder
COPY packages/types ./packages/types
COPY backend ./backend
RUN pnpm --filter @docker-toolkit/types build
RUN pnpm --filter @docker-toolkit/backend build

# Production stage
FROM node:20-alpine AS production
WORKDIR /app

# Copy built artifacts
COPY --from=builder /app/packages/types/dist ./packages/types/dist
COPY --from=builder /app/packages/types/package.json ./packages/types/
COPY --from=builder /app/backend/dist ./backend/dist
COPY --from=builder /app/backend/package.json ./backend/
COPY --from=builder /app/package.json ./

# Copy installed node_modules from deps stage (avoids re-running pnpm install)
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/backend/node_modules ./backend/node_modules

RUN addgroup -S appgroup && adduser -S appuser -G appgroup
USER appuser

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD wget -qO- http://localhost:8080/health || exit 1

CMD ["node", "backend/dist/index.js"]
