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
RUN pnpm install --frozen-lockfile --ignore-scripts

FROM deps AS build
COPY nest-cli.json tsconfig.json tsconfig.build.json tsconfig.seed.json ./
COPY src ./src
COPY prisma ./prisma
RUN pnpm exec prisma generate && pnpm run build

FROM base AS production
ENV NODE_ENV=production
COPY package.json pnpm-lock.yaml ./
COPY prisma ./prisma
RUN pnpm install --frozen-lockfile --prod --ignore-scripts \
  && pnpm add --save-prod prisma@6.19.3 --ignore-scripts \
  && pnpm exec prisma generate \
  && chown -R node:node /app
COPY --from=build --chown=node:node /app/dist ./dist
USER node
EXPOSE 3000
CMD ["sh", "-c", "node --input-type=module -e \"import { readFileSync } from 'node:fs'; const v=JSON.parse(readFileSync('package.json','utf8')).version; console.log('opengate-api deploy version='+v);\" && node ./node_modules/prisma/build/index.js migrate deploy && node dist/main.js"]