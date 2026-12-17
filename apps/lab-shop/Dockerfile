# SHP-057 / SHP-058: Commercial Class A lab-shop container image
# Designed to run as non-root `node` user with `--read-only` root filesystem.
# Use `LAB_STORAGE=memory` (zero-write default) or mount a tmpfs volume at `/tmp/lab-data`.

FROM node:24.12.0-slim AS builder
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/lab-shop/package.json ./apps/lab-shop/package.json
COPY packages ./packages
RUN npm ci --omit=dev

FROM node:24.12.0-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=4100 \
    LAB_STORAGE=memory \
    DATA_ROOT=/tmp/lab-data \
    HOME=/tmp
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/packages ./packages
COPY core ./core
COPY apps/lab-shop ./apps/lab-shop
COPY labs ./labs
RUN mkdir -p /tmp/lab-data && chown -R node:node /tmp/lab-data
USER node
EXPOSE 4100
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4100)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["npx", "tsx", "apps/lab-shop/server.ts"]
