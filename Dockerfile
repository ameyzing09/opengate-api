# syntax=docker/dockerfile:1

FROM node:22.12.0-bookworm-slim AS base
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
ENV PNPM_HOME=/pnpm
ENV PATH="${PNPM_HOME}:${PATH}"

FROM base AS deps
COPY package.json pnpm-lock.yaml ./
COPY prisma ./prisma
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN pnpm exec prisma generate && pnpm run build

FROM base AS production
ARG APP_VERSION=
ENV NODE_ENV=production
ENV APP_VERSION=${APP_VERSION}
COPY package.json pnpm-lock.yaml ./
COPY prisma ./prisma
RUN pnpm install --frozen-lockfile --prod \
  && pnpm add --save-prod prisma@6.19.3 \
  && pnpm exec prisma generate \
  && chown -R node:node /app
COPY --from=build --chown=node:node /app/dist ./dist
USER node
EXPOSE 3000
CMD ["sh", "-c", "echo \"opengate-api deploy version=${APP_VERSION:-package-default}\" && node ./node_modules/prisma/build/index.js migrate deploy && node dist/main.js"]