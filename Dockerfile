FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
# The Prisma postinstall reads DATABASE_URL; the build does not use live data.
RUN DATABASE_URL=file:/tmp/defectai-build.db npm ci --include=dev
COPY . .
RUN DATABASE_URL=file:/tmp/defectai-build.db AI_PROVIDER=mock npm run build
ENV NODE_ENV=production
EXPOSE 3000
# Railway mounts the volume before this command starts. Keep CLI available at runtime.
CMD ["sh", "-c", "npx --no-install prisma migrate deploy && exec npm run start -- --hostname 0.0.0.0"]
