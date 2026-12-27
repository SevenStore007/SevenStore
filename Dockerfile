FROM node:22-slim AS dependencias
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:22-slim
ENV NODE_ENV=production STORAGE_DIR=/dados
WORKDIR /app
COPY --from=dependencias /app/node_modules ./node_modules
COPY package.json ./
COPY database/migrations ./database/migrations
COPY scripts ./scripts
COPY src ./src
COPY public ./public
RUN mkdir /dados && chown node:node /dados
# O processo não roda como root e não consegue alterar o próprio código.
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD ["node", "-e", "fetch('http://127.0.0.1:3000/saude').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["sh", "-c", "node scripts/migrar.js && exec node src/server.js"]
