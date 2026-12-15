# フル構成の画面。ビルドした画面を nginx で配り、/api/ を Java の API へ中継する。
# 画面と API が同じオリジンになるので、ブラウザから見て CORS の設定が要らない。
FROM node:22-alpine AS build
WORKDIR /src
COPY web/package.json ./
RUN npm install --no-audit --no-fund
COPY web/ ./
COPY contract/ /contract/
# API_URL を空にすると、画面は同じオリジンの /api/... を呼ぶ
RUN API_URL= node build.mjs

FROM nginx:1.27-alpine
COPY web/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /src/dist /usr/share/nginx/html
# API_UPSTREAM: 中継先の API（docker compose では http://api:8080、ネット公開では API の公開 URL）
ENV API_UPSTREAM=http://api:8080 \
    PORT=80 \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 \
    NGINX_ENVSUBST_FILTER="^(API_UPSTREAM|PORT|NGINX_LOCAL_RESOLVERS)$"
EXPOSE 80
