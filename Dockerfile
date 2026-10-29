# Battle Room: one static page plus a tiny Node server that collects the game's diagnostics log.
FROM node:22-alpine
WORKDIR /app
COPY index.html serve.mjs ./
ENV PORT=8790 LOG_STDOUT=1
EXPOSE 8790
VOLUME ["/app/logs"]
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8790/logs?n=1 >/dev/null || exit 1
CMD ["node", "serve.mjs"]
