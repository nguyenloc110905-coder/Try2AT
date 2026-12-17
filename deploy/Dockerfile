# ISO-001..ISO-006: Hardened multi-stage base image for Try2AT services
# Pinned Node.js patch version, build toolchain isolated to builder stage, non-root `node` runtime user.

FROM node:24.12.0-slim AS builder
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages ./packages
RUN npm ci --omit=dev

FROM node:24.12.0-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    HOME=/tmp
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/packages ./packages
COPY core ./core
COPY apps ./apps
COPY labs ./labs
USER node
