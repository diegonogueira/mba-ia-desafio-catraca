FROM node:26.15.1-alpine AS base
WORKDIR /app
COPY package.json package-lock.json ./

FROM base AS gates
RUN npm ci --no-audit --no-fund
COPY . .
USER node
CMD ["node", "scripts/gates.mjs"]

FROM base AS app
ENV NODE_ENV=production
RUN npm ci --omit=dev --no-audit --no-fund
COPY src ./src
USER node
EXPOSE 3000
CMD ["node", "src/server.ts"]
