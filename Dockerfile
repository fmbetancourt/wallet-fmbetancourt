# syntax=docker/dockerfile:1
# NODE_VERSION default must equal .nvmrc (enforced by test/meta/node-version.spec.ts).
ARG NODE_VERSION=26.13.1

FROM node:${NODE_VERSION}-slim AS builder
WORKDIR /app
# Node 26 ships no Corepack; install the pinned pnpm before any project file exists, because
# npm refuses to run inside this project (devEngines, ADR 0004).
RUN npm install --global pnpm@12.23.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY scripts/only-pnpm.cjs ./scripts/only-pnpm.cjs
RUN pnpm install --frozen-lockfile
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
RUN pnpm build && pnpm prune --prod --ignore-scripts

FROM node:${NODE_VERSION}-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
# No pnpm in the runtime image: only the build output and production dependencies.
COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
