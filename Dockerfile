# syntax=docker/dockerfile:1.7
FROM node:20-slim@sha256:2cf067cfed83d5ea958367df9f966191a942351a2df77d6f0193e162b5febfc0 AS builder
WORKDIR /workspace/asset-allocation-ui

ARG VITE_API_BASE_URL=/api
ARG VITE_PORT=5174
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ENV VITE_PORT=${VITE_PORT}

RUN npm install -g pnpm

COPY package.json pnpm-lock.yaml ./
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc,required=true \
    pnpm install --frozen-lockfile

COPY . ./
RUN pnpm run build

FROM nginx:alpine@sha256:2f07d83bf561b506400dc183b1b2003803e39efbd22451f848adaba14d28c7c7
WORKDIR /usr/share/nginx/html
RUN rm -rf ./*

COPY --from=builder /workspace/asset-allocation-ui/dist .
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY docker/write-ui-runtime-config.sh /docker-entrypoint.d/30-write-ui-runtime-config.sh
RUN chmod +x /docker-entrypoint.d/30-write-ui-runtime-config.sh

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
