# HRP-037 / HRP-038: Hardened Corporate Internal HR Portal container image
# Non-root `node` user, compatible with `--read-only --cap-drop=ALL --security-opt=no-new-privileges`.
# Outbound network can be completely disabled (`--network=internal`) — SSO IdP and PDF worker run locally.

FROM node:24.12.0-slim AS builder
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages ./packages
RUN npm ci --omit=dev

FROM node:24.12.0-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=4200 \
    HOME=/tmp
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/packages ./packages
COPY core ./core
COPY apps/lab-shop/ui.ts ./apps/lab-shop/ui.ts
COPY apps/hr-portal ./apps/hr-portal
USER node
EXPOSE 4200
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4200)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["npx", "tsx", "apps/hr-portal/server.ts"]
