# syntax=docker/dockerfile:1.7
# Hanzo Post — the SPA, the Postiz door, and a /v1 proxy to api.hanzo.ai.
FROM oven/bun:1-alpine AS build
WORKDIR /build
ENV CI=true PATH=/root/.local/bin:$PATH
RUN apk add --no-cache curl ca-certificates \
 && curl -fsSL https://hanzo.sh | sh -s -- hanzo

COPY package.json ./
RUN bun install

COPY tsconfig.json index.html ./
COPY src src
COPY scripts scripts
COPY server server
COPY e2e e2e

RUN (if hanzo build --help 2>&1 | grep -q -- '--base'; then bun run build; else bun run typecheck && hanzo serve build && bun scripts/base.ts dist; fi) \
 && [ -s dist/index.html ] \
 && [ -d dist/post/assets ] \
 && grep -q /post/assets/ dist/index.html

FROM oven/bun:1-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY --from=build /build/dist ./dist
COPY server ./server
EXPOSE 3000
CMD ["bun", "server/http.ts"]
