# Battle Room: build the client with Vite and run the headless sim tests, then ship a small
# runtime image with only the server and the built page. Runs as the unprivileged node user.
# dev: the source is bind-mounted; node_modules lives in a named volume, which Docker seeds from this
# image's directory, so it must already exist and belong to the unprivileged user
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

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8790 LOG_STDOUT=1 LOG_DIR=/app/logs
COPY --from=build /app/dist ./dist
COPY server ./server
RUN mkdir -p /app/logs && chown node:node /app/logs
USER node
EXPOSE 8790
VOLUME ["/app/logs"]
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8790/healthz >/dev/null || exit 1
CMD ["node", "server/serve.mjs"]
