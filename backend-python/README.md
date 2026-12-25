# Python 后端（大肥鱼AI 对讲 / 与 Go 版并存）

独立于 `backend/` 的 Python 实现，接口与 Go 版一致；仅使用 Python 标准库，无需 `pip install`。

## 运行

```shell
# 默认监听 127.0.0.1:8890
cd backend-python
python3 server.py

# 或在项目根目录运行，并换端口
SERVER_PORT=8891 python3 backend-python/server.py
```

默认路径：

- 静态目录：`../frontend/dist`（按脚本位置解析，不依赖当前工作目录）
- 人设文件：同目录 `persona.txt`
- 与 Go 版共用同一份前端构建产物

## 环境变量

与 Go 版一致：`ARK_API_KEY`、`ARK_BASE_URL`、`LLM_ENDPOINT_ID`、`SERVER_HOST`、`SERVER_PORT`、`STATIC_DIR`、`CORS_ORIGIN`、`TLS_CERT_FILE`、`TLS_KEY_FILE`；额外支持 `PERSONA_FILE`、`UPSTREAM_USER_AGENT`。

## 与 Go 版的差异

- Python 直接读取 `persona.txt`；Go 用 `//go:embed` 编进二进制。
- Python 用 `ThreadingHTTPServer` + `urllib`；Go 用 `net/http`。
- 接口、SSE 格式、动态配置字段（`api_key` / `model` / `ark_base_url`）完全一致。
- 上游请求默认 UA 为 `dafeiyu-ai-chat/1.0`，避免 Cloudflare 拦截 `Python-urllib`；可用 `UPSTREAM_USER_AGENT` 覆盖。

## Docker

```shell
docker build -f Dockerfile.python -t dafeiyu-ai-chat-python:whale .
docker run -d --name dafeiyu-ai-chat-python -p 8890:8890 \
  -e ARK_API_KEY=<方舟 API Key> \
  dafeiyu-ai-chat-python:whale
```
