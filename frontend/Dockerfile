FROM node:26.15.1-alpine AS build

ARG APP_ENVIRONMENT="local"

ENV API_URL="/api" \
    APP_ENVIRONMENT=$APP_ENVIRONMENT

WORKDIR /app
COPY package.json ./
RUN npm install --global "$(node -p "require('./package.json').packageManager")"

ARG SENTRY_ORG="cruiseteam"
ARG SENTRY_PROJECT="frontend-staging"

ENV SENTRY_ORG=$SENTRY_ORG \
    SENTRY_PROJECT=$SENTRY_PROJECT

COPY bun.lock bunfig.toml ./
COPY frontend/package.json frontend/package.json
COPY backend/package.json backend/package.json
RUN --mount=type=cache,id=bun,target=/root/.bun/install/cache \
    bun install --frozen-lockfile

COPY .oxfmtrc.json ./
COPY frontend ./frontend
WORKDIR /app/frontend
ARG APP_VERSION
RUN --mount=type=secret,id=sentry_auth_token,required=false \
    export SENTRY_AUTH_TOKEN=$(cat /run/secrets/sentry_auth_token 2>/dev/null || true) && \
    bun run build

FROM nginxinc/nginx-unprivileged:stable-alpine-slim

ARG API_URL="http://backend:8080/"

ENV API_URL=$API_URL

WORKDIR /app
COPY frontend/nginx.conf /etc/nginx/templates/default.conf.template
COPY --chmod=755 frontend/docker-entrypoint.d/90-runtime-config.sh /docker-entrypoint.d/90-runtime-config.sh
COPY frontend/sentry-ca/ /etc/nginx/sentry-ca/
RUN cat /etc/ssl/certs/ca-certificates.crt /etc/nginx/sentry-ca/*.pem > /etc/nginx/sentry-ca.crt
COPY --from=build --chown=nginx:nginx /app/frontend/dist /app/

EXPOSE 8080
