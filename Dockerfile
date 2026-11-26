FROM node:24-bookworm-slim AS base
WORKDIR /app

FROM base AS dependencies
COPY . .
RUN --mount=type=cache,target=/root/.npm npm ci

FROM dependencies AS build
ENV NITRO_PRESET=node-server
RUN npm run build

FROM base AS runtime
ENV NODE_ENV=production \
    NITRO_HOST=0.0.0.0 \
    NITRO_PORT=3000
COPY --from=build --chown=node:node /app/.output/ ./.output/
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
