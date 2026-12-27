#!/usr/bin/env python3
"""
大肥鱼AI 对讲 Python 后端（标准库实现，和 Go 版接口一致）。

- POST /api/chat：接收 messages，拼接 persona.txt 作为 system，
  转发到火山方舟 /chat/completions（stream=True），以 SSE 回传 delta。
- 其余路径：静态托管 frontend/dist。
- 运行时配置优先级：请求体 api_key/model/ark_base_url > 环境变量。

仅使用 Python 标准库，无需 pip install。
"""

from __future__ import annotations

import json
import logging
import os
import ssl
import sys
import urllib.error
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_STATIC_DIR = (BASE_DIR.parent / "frontend" / "dist").resolve()
DEFAULT_PERSONA_FILE = BASE_DIR / "persona.txt"


def env_int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, str(default)))
    except ValueError:
        return default


ARK_API_KEY = os.getenv("ARK_API_KEY", "")
ARK_BASE_URL = os.getenv("ARK_BASE_URL", "https://ark.cn-beijing.volces.com/api/v3")
LLM_ENDPOINT_ID = os.getenv("LLM_ENDPOINT_ID", "ep-20260615144919-r6gpx")
SERVER_HOST = os.getenv("SERVER_HOST", "127.0.0.1")
SERVER_PORT = env_int("SERVER_PORT", 8890)
STATIC_DIR = str(
    Path(os.getenv("STATIC_DIR", str(DEFAULT_STATIC_DIR))).expanduser().resolve()
)
CORS_ORIGIN = os.getenv("CORS_ORIGIN", "http://localhost:8080")
TLS_CERT_FILE = os.getenv("TLS_CERT_FILE", "")
TLS_KEY_FILE = os.getenv("TLS_KEY_FILE", "")
PERSONA_FILE = Path(
    os.getenv("PERSONA_FILE", str(DEFAULT_PERSONA_FILE))
).expanduser()
UPSTREAM_USER_AGENT = os.getenv("UPSTREAM_USER_AGENT", "dafeiyu-ai-chat/1.0")

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(message)s",
)
logger = logging.getLogger("dafeiyu-ai-chat-python")


def load_system_prompt() -> str:
    try:
        return PERSONA_FILE.read_text(encoding="utf-8")
    except OSError as exc:
        logger.warning("cannot read persona file %s: %s", PERSONA_FILE, exc)
        return ""


SYSTEM_PROMPT = load_system_prompt()
ALLOWED_ORIGINS = [item.strip() for item in CORS_ORIGIN.split(",") if item.strip()]


def pick_string(value: object, fallback: str) -> str:
    if isinstance(value, str) and value.strip():
        return value.strip()
    return fallback


def summarize_upstream_body(body: str) -> str:
    text = body.strip()
    if text.startswith("<"):
        if "cloudflare" in text.lower():
            return "上游返回 Cloudflare 拦截页面（可能是代理/WAF 拦截）"
        return "上游返回 HTML 页面（可能被代理/网关拦截）"
    return text[:500] + ("..." if len(text) > 500 else "")


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=STATIC_DIR, **kwargs)

    # 减少静态资源请求日志噪音，只保留 debug
    def log_message(self, fmt: str, *args) -> None:
        logger.debug("%s - %s", self.address_string(), fmt % args)

    def set_cors(self) -> None:
        origin = self.headers.get("Origin", "")
        if origin and origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.set_cors()
        self.end_headers()

    def do_GET(self) -> None:
        if urlparse(self.path).path == "/api/chat":
            self.send_error(405, "method not allowed")
            return
        super().do_GET()

    def do_POST(self) -> None:
        if urlparse(self.path).path != "/api/chat":
            self.send_error(404, "not found")
            return
        self.handle_chat()

    def send_sse_headers(self) -> None:
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "close")
        self.send_header("X-Accel-Buffering", "no")
        self.set_cors()
        self.end_headers()
        self.close_connection = True

    def write_sse(self, payload: dict) -> None:
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.wfile.write(b"data: " + data + b"\n\n")
        self.wfile.flush()

    def finish_sse(self) -> None:
        self.wfile.write(b"data: [DONE]\n\n")
        self.wfile.flush()

    def read_request_json(self) -> dict | None:
        try:
            length = int(self.headers.get("Content-Length", "0") or "0")
        except ValueError:
            length = 0
        if length <= 0 or length > 1 << 20:
            return None
        try:
            return json.loads(self.rfile.read(length))
        except (json.JSONDecodeError, UnicodeDecodeError):
            return None

    def handle_chat(self) -> None:
        payload = self.read_request_json()
        if payload is None:
            self.send_error(400, "invalid request body")
            return

        incoming = payload.get("messages")
        if not isinstance(incoming, list) or not incoming:
            self.send_error(400, "messages is empty")
            return

        requested_key = pick_string(payload.get("api_key"), "")
        requested_base = pick_string(payload.get("ark_base_url"), "")
        api_key = requested_key or ARK_API_KEY
        model = pick_string(payload.get("model"), LLM_ENDPOINT_ID)
        ark_base_url = requested_base or ARK_BASE_URL

        messages = [{"role": "system", "content": SYSTEM_PROMPT}]
        for message in incoming:
            if not isinstance(message, dict):
                continue
            role = message.get("role")
            content = message.get("content")
            if role in ("user", "assistant") and isinstance(content, str):
                messages.append({"role": role, "content": content})

        self.send_sse_headers()

        try:
            if not api_key:
                self.write_sse({"error": "server ARK_API_KEY is not set"})
                self.finish_sse()
                return

            if requested_base:
                # 自定义网关必须自带 Key：否则服务端 Key 会被发到请求方指定的地址。
                if not requested_key and ARK_API_KEY:
                    self.write_sse({"error": "使用自定义网关时必须同时提供 API Key"})
                    self.finish_sse()
                    return
                parsed = urlparse(requested_base)
                if parsed.scheme not in ("http", "https") or not parsed.netloc:
                    self.write_sse({"error": "网关地址必须是 http(s) URL"})
                    self.finish_sse()
                    return

            body = json.dumps(
                {"model": model, "messages": messages, "stream": True},
                ensure_ascii=False,
            ).encode("utf-8")
            upstream_url = ark_base_url.rstrip("/") + "/chat/completions"
            request = urllib.request.Request(
                upstream_url,
                data=body,
                method="POST",
                headers={
                    "Authorization": "Bearer " + api_key,
                    "Content-Type": "application/json",
                    "Accept": "text/event-stream",
                    # Cloudflare 会拦 Python-urllib 默认 UA，这里用普通客户端 UA。
                    "User-Agent": UPSTREAM_USER_AGENT,
                },
            )
            logger.info("upstream POST %s (model=%s)", upstream_url, model)

            with urllib.request.urlopen(request, timeout=60) as response:
                for raw_line in response:
                    line = raw_line.decode("utf-8", errors="replace").strip()
                    if not line.startswith("data:"):
                        continue
                    data = line[5:].strip()
                    if data == "[DONE]":
                        break
                    try:
                        chunk = json.loads(data)
                    except json.JSONDecodeError:
                        continue
                    choices = chunk.get("choices")
                    if not isinstance(choices, list) or not choices:
                        continue
                    delta = choices[0].get("delta") or {}
                    content = delta.get("content")
                    if isinstance(content, str) and content:
                        self.write_sse({"delta": content})

            self.finish_sse()
        except urllib.error.HTTPError as exc:
            detail = exc.read(4096).decode("utf-8", errors="replace").strip()
            summary = summarize_upstream_body(detail)
            logger.error("upstream status %s: %s", exc.code, summary)
            self.safe_write_error(f"upstream HTTP {exc.code}: {summary}")
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            logger.error("upstream request failed: %s", exc)
            self.safe_write_error("upstream request failed: " + str(exc))
        except (BrokenPipeError, ConnectionResetError):
            logger.debug("client disconnected")
        except Exception as exc:  # noqa: BLE001 - 兜底，避免线程静默退出
            logger.exception("chat handler failed")
            self.safe_write_error("internal error: " + str(exc))

    def safe_write_error(self, message: str) -> None:
        try:
            self.write_sse({"error": message})
            self.finish_sse()
        except (BrokenPipeError, ConnectionResetError):
            pass


def main() -> None:
    if not Path(STATIC_DIR).is_dir():
        logger.warning("static dir not found: %s", STATIC_DIR)
    else:
        logger.info("serving static files from %s", STATIC_DIR)

    if not ARK_API_KEY:
        logger.warning("ARK_API_KEY is not set; /api/chat will return an error")
    if bool(TLS_CERT_FILE) != bool(TLS_KEY_FILE):
        logger.warning(
            "TLS_CERT_FILE and TLS_KEY_FILE must be set together; falling back to HTTP"
        )

    server = ThreadingHTTPServer((SERVER_HOST, SERVER_PORT), Handler)

    scheme = "http"
    if TLS_CERT_FILE and TLS_KEY_FILE:
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(TLS_CERT_FILE, TLS_KEY_FILE)
        server.socket = context.wrap_socket(server.socket, server_side=True)
        scheme = "https"

    logger.info(
        "dafeiyu-ai-chat python backend listening on %s://%s:%s (endpoint=%s)",
        scheme,
        SERVER_HOST,
        SERVER_PORT,
        LLM_ENDPOINT_ID,
    )

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        logger.info("stopping")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
