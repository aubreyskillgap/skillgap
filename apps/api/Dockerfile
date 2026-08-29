FROM node:latest

RUN corepack enable

WORKDIR /usr/src/app

COPY package.json pnpm-lock.yaml ./

RUN pnpm install --frozen-lockfile

COPY . .

# RUN npx prisma generate

EXPOSE 3500

CMD ["pnpm", "run", "start:dev"]