# Rebook API (and built web app) in one container.
#   docker build -t rebook . && docker run -p 3000:3000 -v rebook-data:/data -e DEMO_MODE=1 rebook
# On Render, see render.yaml; the persistent disk is mounted at /data.
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-slim
ENV NODE_ENV=production DATA_DIR=/data PORT=3000 HOST=0.0.0.0
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./
COPY --from=build /app/api ./api
COPY --from=build /app/db ./db
COPY --from=build /app/web/dist ./web/dist
EXPOSE 3000
# Runs as root inside the container: hosted persistent disks (Render) mount root-owned at /data.
CMD ["node", "--experimental-transform-types", "--disable-warning=ExperimentalWarning", "api/server.mjs"]
