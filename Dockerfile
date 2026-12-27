# syntax=docker/dockerfile:1

# ---------- 1. 前端构建 ----------
FROM node:22-bookworm-slim AS frontend-builder
WORKDIR /app/frontend

# 先装依赖，利用层缓存
RUN npm install -g pnpm@9
COPY frontend/package.json frontend/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

# 再复制源码并构建
COPY frontend/ ./
RUN pnpm run build

# ---------- 2. 后端构建 ----------
FROM golang:1.25-alpine AS backend-builder
WORKDIR /app/backend

COPY backend/ ./
RUN CGO_ENABLED=0 go build -buildvcs=false -o dafeiyu-ai-chat .

# ---------- 3. 运行镜像 ----------
FROM alpine:3.20

LABEL org.opencontainers.image.title="Dafeiyu-AI-Chat" \
      org.opencontainers.image.description="大肥鱼 / 鲸鱼娘网页对话镜像：Go SSE 后端 + Modern.js 前端 + 浏览器语音"

RUN apk add --no-cache ca-certificates \
    && addgroup -S app \
    && adduser -S -G app app

WORKDIR /app

COPY --from=frontend-builder /app/frontend/dist /app/frontend/dist
COPY --from=backend-builder /app/backend/dafeiyu-ai-chat /app/dafeiyu-ai-chat
# 开源声明随静态目录一起发布，满足 Apache-2.0 的声明留存要求
COPY LICENSE /app/frontend/dist/LICENSE
COPY THIRD_PARTY_NOTICES.md /app/frontend/dist/THIRD_PARTY_NOTICES.md
COPY licenses /app/frontend/dist/licenses
RUN chmod -R a+rX /app/frontend/dist

ENV SERVER_HOST=0.0.0.0 \
    SERVER_PORT=8890 \
    STATIC_DIR=/app/frontend/dist

EXPOSE 8890
USER app
ENTRYPOINT ["/app/dafeiyu-ai-chat"]
