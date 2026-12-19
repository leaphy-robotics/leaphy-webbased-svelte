# Build from the repo root so the pnpm workspace lockfile is available:
#   docker build -f packages/server/Dockerfile .

FROM node:24-slim AS build
WORKDIR /repo
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --filter @leaphy-robotics/help-server \
	&& pnpm --filter @leaphy-robotics/help-server deploy --prod --legacy /app

FROM node:24-slim
RUN apt-get update \
	&& apt-get upgrade -y \
	&& rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV PORT=8787
WORKDIR /app
COPY --from=build --chown=node:node /app /app
USER node

EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
	CMD node -e "fetch('http://localhost:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "src/index.ts"]
