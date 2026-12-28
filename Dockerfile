FROM node:24-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY qa70/prisma/schema.prisma prisma/schema.prisma
RUN npm init -y && npm install --no-fund --no-audit prisma@6.19.3 @prisma/client@6.19.3 @prisma/adapter-libsql@6.19.3 typescript@5.9.3 && npx prisma generate
COPY qa70/ ./
USER node
CMD ["node","qa.mjs"]
