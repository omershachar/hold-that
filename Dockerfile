# Battle Room server image: builds the client and runs every test in the build stage (a failing test fails
# the image), then ships only what the server needs. Runs as the unprivileged node user.
# Configuration is environment only; see server/serve.mjs for the full list.

# dev: the source is bind-mounted by `docker compose --profile dev up`; node_modules lives in a named volume
FROM node:22-alpine AS dev
WORKDIR /app
RUN mkdir -p /app/node_modules && chown node:node /app/node_modules
USER node
ENV npm_config_cache=/tmp/.npm
CMD ["sh", "-c", "npm ci --no-audit --no-fund && npx vite --host 0.0.0.0"]

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm test && npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=8790 HOST=0.0.0.0 LOG_DIR=/app/logs
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --omit=optional --no-audit --no-fund && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY server ./server
COPY src/sim ./src/sim
COPY src/net ./src/net
RUN mkdir -p /app/logs && chown node:node /app/logs
USER node
EXPOSE 8790
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" >/dev/null || exit 1
CMD ["node", "server/serve.mjs"]
