# ---- Build stage -----------------------------------------------------------
# Dev dependencies (Nest CLI, TypeScript) are required to compile the app.
FROM node:22-alpine AS builder

WORKDIR /app

# better-sqlite3 is a native module and needs a toolchain while installing.
RUN apk add --no-cache python3 make g++

COPY package*.json ./
RUN npm ci --include=dev

COPY . .
RUN npm run build && npm prune --omit=dev

# ---- Runtime stage ---------------------------------------------------------
FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

# Runtime directories (SQLite fallback + uploaded documents).
RUN addgroup -S app && adduser -S app -G app \
    && mkdir -p /app/data /app/uploads /app/private-storage \
    && chown -R app:app /app/data /app/uploads /app/private-storage

COPY --from=builder --chown=app:app /app/node_modules ./node_modules
COPY --from=builder --chown=app:app /app/dist ./dist
COPY --from=builder --chown=app:app /app/package.json ./package.json
COPY --from=builder --chown=app:app /app/templates ./templates

USER app

EXPOSE 3001

CMD ["node", "dist/main.js"]
