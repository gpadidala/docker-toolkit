FROM node:20-alpine AS base
WORKDIR /app
RUN corepack enable pnpm

FROM base AS deps
COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml* ./
COPY packages/types/package.json ./packages/types/
COPY frontend/package.json ./frontend/
RUN pnpm install --frozen-lockfile --filter @docker-toolkit/frontend --filter @docker-toolkit/types

FROM deps AS builder
COPY packages/types ./packages/types
COPY frontend ./frontend
RUN pnpm --filter @docker-toolkit/types build
RUN pnpm --filter @docker-toolkit/frontend build

FROM nginx:1.27-alpine AS production
COPY --from=builder /app/frontend/dist /usr/share/nginx/html
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf

RUN addgroup -S appgroup && adduser -S appuser -G appgroup
RUN chown -R appuser:appgroup /usr/share/nginx/html

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000 || exit 1

CMD ["nginx", "-g", "daemon off;"]
