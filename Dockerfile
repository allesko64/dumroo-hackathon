FROM node:22-bookworm-slim
WORKDIR /project
COPY . .
RUN corepack enable && pnpm install --frozen-lockfile --filter @helix/cli... --filter helix-research
USER node
ENTRYPOINT ["node", "scripts/docker-entry.mjs"]
CMD ["--input", "/data"]
