FROM node:20-alpine AS base
WORKDIR /app

# Install dependencies
FROM base AS deps
COPY package*.json ./
COPY apps/api/package*.json ./apps/api/
COPY packages/types/package*.json ./packages/types/
RUN npm ci --workspace=apps/api --workspace=packages/types

# Build
FROM deps AS build
COPY apps/api ./apps/api
COPY packages/types ./packages/types
RUN npm run build --workspace=apps/api

# Production image
FROM base AS runner
ENV NODE_ENV=production
COPY --from=build /app/apps/api/dist ./dist
COPY --from=build /app/apps/api/node_modules ./node_modules
COPY --from=build /app/apps/api/prisma ./prisma

EXPOSE 4000
CMD ["node", "dist/index.js"]
