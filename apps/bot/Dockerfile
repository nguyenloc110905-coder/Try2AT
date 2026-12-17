# BOT-003 / BOT-004 / BOT-005 / BOT-008 / BOT-009:
# Dedicated Sandboxed Admin Visit Bot container image (separate from lab app containers).
# Runs as unprivileged non-root `botuser`, compatible with:
#   docker run --read-only --tmpfs /tmp:rw,noexec,nosuid,size=128m \
#     --memory=512m --cpus=1.0 --pids-limit=128 \
#     --cap-drop=ALL --security-opt=no-new-privileges \
#     --network=lab-internal-no-egress

FROM node:24.12.0-slim AS builder
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages ./packages
RUN npm ci --omit=dev

FROM node:24.12.0-slim AS runtime
RUN groupadd --system botgroup && useradd --system --gid botgroup --create-home botuser
WORKDIR /app
ENV NODE_ENV=production \
    PORT=4300 \
    HOME=/tmp \
    PLAYWRIGHT_BROWSERS_PATH=/tmp/pw-browsers \
    BOT_TIMEOUT_MS=10000 \
    BOT_MAX_CONCURRENCY=2 \
    BOT_MAX_QUEUE_DEPTH=20
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/packages ./packages
COPY core ./core
COPY apps/lab-shop/ui.ts ./apps/lab-shop/ui.ts
COPY apps/bot ./apps/bot
USER botuser
EXPOSE 4300
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4300)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["npx", "tsx", "apps/bot/server.ts"]
