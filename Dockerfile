# Hold That server image: builds the client and runs every test in the build stage (a failing test fails
# the image), then ships only what the server needs. Runs as the unprivileged node user.
# Configuration is environment only; see server/serve.mjs for the full list.

FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
# Voice orders' speech model (41 MB, never in git: tools/voice-model.mjs): fetched and checked in a layer of its own, before the source, so a
# change to the code does not fetch it again. --strict: an image without it fails here rather than shipping a game whose voice cannot start
COPY src/client/voicemodel.js src/client/voicemodel.js
COPY tools/voice-model.mjs tools/voice-model.mjs
RUN node tools/voice-model.mjs --strict
COPY . .
# TESTS=0: the live game's updater, which takes a main whose changes were tested before they were merged
ARG TESTS=1
RUN if [ "$TESTS" = 1 ]; then npm test; fi && npm run build

FROM node:26-alpine AS runtime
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
# the commit this image is of, for the status page (there is no .git in here). Last, so a new commit rebuilds no layer above
ARG GIT_COMMIT=
ENV GIT_COMMIT=$GIT_COMMIT
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" >/dev/null || exit 1
CMD ["node", "server/serve.mjs"]
