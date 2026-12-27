# Bun is pinned to the same minor as CI and the workspace packageManager.
# The GHCR mirror is used because Docker Hub rate-limits anonymous GitHub
# runner pulls.
FROM ghcr.io/deji-dd/bun-base:1.5.0 AS deps
WORKDIR /app
COPY package.json bun.lock bunfig.toml tsconfig.json ./
COPY packages ./packages
RUN bun install --frozen-lockfile

FROM ghcr.io/deji-dd/bun-base:1.5.0 AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3006

COPY --from=deps /app/node_modules ./node_modules
COPY package.json bun.lock bunfig.toml tsconfig.json ./
COPY packages ./packages
COPY src ./src
COPY scripts/forward-bot.ts scripts/forward-preview.ts ./scripts/

EXPOSE 3006
CMD ["bun", "run", "scripts/forward-bot.ts"]
