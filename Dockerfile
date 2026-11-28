# Rebook MVP: one container serving the API and the built web app.
# docker build -t rebook . && docker run -p 3000:3000 -v rebook-data:/data rebook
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
VOLUME ["/data"]
EXPOSE 3000
USER node
CMD ["node", "--experimental-transform-types", "--disable-warning=ExperimentalWarning", "api/server.mjs"]
