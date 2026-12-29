# the server of images of charts, see server/README.md; built from the root of
# the repository: docker build -f server/Dockerfile -t gen-vis-server .
# (node:24-trixie-slim, all architectures)
FROM node:24-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
# (the check needs ajv and what it needs)
RUN npm run lib && mkdir -p /modules && cd node_modules && cp -r ajv fast-deep-equal fast-uri json-schema-traverse require-from-string /modules

FROM node:24-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6
# (the texts of gen-vis are in Inter, which is in the package, the fonts are the ones of definitions and of other scripts)
RUN apt-get update \
    && apt-get install -y --no-install-recommends chromium fonts-dejavu-core fonts-liberation fonts-noto-core \
    && rm -rf /var/lib/apt/lists/* && fc-cache -f
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/bin ./bin
COPY --from=build /app/server ./server
COPY --from=build /app/dist-lib ./dist-lib
COPY --from=build /app/schema.json ./
COPY --from=build /modules ./node_modules
ENV NODE_ENV=production GEN_VIS_BROWSER=/usr/bin/chromium HOME=/tmp PORT=8080
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD ["node", "server/health.js"]
CMD ["node", "server/index.js"]
