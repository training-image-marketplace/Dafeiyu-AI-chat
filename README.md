# 大肥鱼AI 对讲 · Dafeiyu-AI-Chat

大肥鱼AI 对讲（目录 `Dafeiyu-AI-chat`）是从 `live_voice_call`（火山方舟语音通话 demo）改造而来的网页对话项目，现作为「大肥鱼 / 鲸鱼娘」实训项目的网页镜像。角色为社区二创的**蓝色大肥鱼 / 鲸鱼娘**，人设来自 `backend/persona.txt`；支持文字与浏览器语音输入、可选朗读。后端提供 **Go** 与 **Python** 两个独立实现（`backend/`、`backend-python/`），接口一致。**非 DeepSeek 官方项目。**

本镜像定位为**纯课程练习**：不实现 `/internal/switches`，不需要在平台登记为 SUT，也不接平台的缺陷/菜单开关。

## 目录

| 路径 | 说明 |
|---|---|
| `backend/` | Go 版后端：`/api/chat` SSE 流式对话 + 静态托管 `frontend/dist`；支持可选 TLS |
| `backend-python/` | Python 版后端（标准库实现），接口与 Go 版一致 |
| `frontend/` | Modern.js 2.60 + React 18 + TS + Tailwind；聊天界面 + 语音输入 / 朗读 |
| `backend/persona.txt` | 大肥鱼 / 鲸鱼娘系统提示词，`//go:embed` 注入 |
| `frontend/src/assets/whale/` | 鲸鱼娘头像素材（Apache-2.0，来源与署名见 `THIRD_PARTY_NOTICES.md`） |
| `LICENSE` | 项目代码 MIT 许可 |
| `THIRD_PARTY_NOTICES.md` | 第三方素材来源、许可与社区二创声明 |
| `Dockerfile` | Go 版多阶段构建：Node 前端 → Go 后端 → Alpine 运行镜像 |
| `docker-compose.yml` | Go 版一键构建/运行 |
| `Dockerfile.python` | Python 版多阶段构建：Node 前端 → Python 标准库后端 |
| `docker-compose.python.yml` | Python 版一键构建/运行 |
| `backend/dafeiyu-ai-chat` | 本地构建的 Go 原生二进制（`go build -buildvcs=false -o dafeiyu-ai-chat .`） |

## 运行

先安装并构建前端（需要 Node 22；仓库带 `pnpm-lock.yaml`，Docker 构建也用 pnpm）：

```shell
cd frontend
pnpm install
pnpm run build
```

不用 pnpm 时也可以 `npm install && npm run build`，但依赖版本以 pnpm 锁文件为准。

启动后端（单端口同时提供页面和 API）：

```shell
cd backend
go build -buildvcs=false -o dafeiyu-ai-chat .
ARK_API_KEY=<方舟 API Key> ./dafeiyu-ai-chat
# 打开 http://localhost:8890
```

没有 key 也能起，`/api/chat` 会返回 SSE 错误事件；也可以不配环境变量，直接在页面设置里填 Key。

### 局域网 / 麦克风

浏览器只在**安全上下文**下允许麦克风：`https` 或 `localhost`。局域网用 `http://192.168.x.x:8890` 访问时，语音输入会被浏览器拦截。可以给后端配自签证书：

```shell
# 把 192.168.1.10 换成你的局域网 IP
openssl req -x509 -newkey rsa:2048 -nodes \
  -keyout key.pem -out cert.pem -days 365 \
  -subj "/CN=192.168.1.10" \
  -addext "subjectAltName=IP:192.168.1.10"

SERVER_HOST=0.0.0.0 TLS_CERT_FILE=cert.pem TLS_KEY_FILE=key.pem ./dafeiyu-ai-chat
# 打开 https://192.168.1.10:8890，浏览器提示证书不受信任时选择继续
```

手机/其他设备如果仍拦截自签证书，可改用 `mkcert` 生成本地 CA，或在演示机上用 `http://localhost:8890` 直接演示。语音识别本身还需要浏览器支持（Chrome/Edge 最稳）。页面设置里的服务地址留空即可，会自动跟随当前页面地址。

前端开发模式（改 UI 热更新）：

```shell
cd frontend
pnpm install
pnpm run dev        # http://localhost:8080
```

前端 `src/config.ts` 的默认服务地址 `DEFAULT_SETTINGS.apiBase` 为空，表示与当前页面同源（跨设备/局域网访问时自动用当前页面地址）。使用 `npm run dev` 时，请在页面设置里把服务地址填成 `http://localhost:8890`。后端 CORS 放行 `CORS_ORIGIN`（默认 `http://localhost:8080`）。

## Docker 镜像

> `Dockerfile` / `docker-compose.yml` 是 **Go 版**；**Python 版**见 `Dockerfile.python` / `docker-compose.python.yml`。

多阶段构建（Node 22 构建前端 → Go 1.25 构建后端 → Alpine 运行），最终镜像约 34MB：

```shell
# 构建（服务器通常是 amd64）
docker buildx build --platform linux/amd64 -t dafeiyu-ai-chat:whale --load .

# 运行
docker run -d --name dafeiyu-ai-chat -p 8890:8890 \
  -e ARK_API_KEY=<方舟 API Key> \
  dafeiyu-ai-chat:whale
# 打开 http://localhost:8890
```

也可以用 compose：

```shell
ARK_API_KEY=<方舟 API Key> docker compose up -d --build
```

局域网 HTTPS（麦克风）时挂载证书并设置环境变量：

```shell
docker run -d --name dafeiyu-ai-chat -p 8890:8890 \
  -v "$PWD/certs:/certs:ro" \
  -e TLS_CERT_FILE=/certs/cert.pem \
  -e TLS_KEY_FILE=/certs/key.pem \
  dafeiyu-ai-chat:whale
```

- 镜像内已设置 `SERVER_HOST=0.0.0.0`、`STATIC_DIR=/app/frontend/dist`；页面设置里服务地址留空（同源）即可。
- 开源声明随镜像发布：`/LICENSE`、`/THIRD_PARTY_NOTICES.md`、`/licenses/Apache-2.0.txt`。
- Apple Silicon 本地运行 amd64 镜像会有 emulation 警告；需要原生 arm64 时改用 `--platform linux/arm64` 重新构建。
- 没有 buildx 时可直接 `docker build -t dafeiyu-ai-chat:whale .`；需要分发镜像时用 `docker save -o dafeiyu-ai-chat-whale.tar dafeiyu-ai-chat:whale`，对方 `docker load -i dafeiyu-ai-chat-whale.tar`。

## Python 后端（可选）

Python 版在 `backend-python/`，只依赖标准库，接口与 Go 版一致：

```shell
cd backend-python
python3 server.py          # 默认 127.0.0.1:8890
# 或在项目根目录、换端口
SERVER_PORT=8891 python3 backend-python/server.py
```

- 静态目录默认 `../frontend/dist`（按脚本位置解析），人设读同目录 `persona.txt`。
- 环境变量与 Go 版一致，额外支持 `PERSONA_FILE`、`UPSTREAM_USER_AGENT`（默认 `dafeiyu-ai-chat/1.0`，避免 Cloudflare 拦截 `Python-urllib`）。
- Docker：`docker build -f Dockerfile.python -t dafeiyu-ai-chat-python:whale .`，或 `ARK_API_KEY=... docker compose -f docker-compose.python.yml up -d --build`。
- 两个后端不要同时占用同一个端口；想对比时给 Python 版换 `SERVER_PORT`，在页面设置里把服务地址指向它。

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `ARK_API_KEY` | 空 | 火山方舟 API Key（必填才能对话） |
| `ARK_BASE_URL` | `https://ark.cn-beijing.volces.com/api/v3` | 方舟网关地址 |
| `LLM_ENDPOINT_ID` | `ep-20260615144919-r6gpx` | 方舟推理接入点 ID |
| `SERVER_HOST` / `SERVER_PORT` | `127.0.0.1` / `8890` | 后端监听；局域网演示设为 `0.0.0.0` |
| `STATIC_DIR` | `../frontend/dist` | 前端静态目录，存在才托管 |
| `CORS_ORIGIN` | `http://localhost:8080` | 允许跨域的前端 origin，逗号分隔 |
| `TLS_CERT_FILE` / `TLS_KEY_FILE` | 空 | 同时设置时启用 HTTPS（局域网麦克风需要） |

## 语音能力

- **语音输入**：输入框左侧麦克风按钮，使用浏览器 `SpeechRecognition`（Chrome/Edge 支持较好）。识别结果先填入输入框，可编辑后发送。
- **语音输出**：默认只显示文字；设置里可开启“自动朗读回复”，并可选择普通话音色；每条助手回复下方也有“🔊 朗读”按钮，使用浏览器 `speechSynthesis`（系统语音）。默认会优先选择 `zh-CN`，排除粤语 `zh-HK`。
- **限制**：麦克风需要 HTTPS 或 localhost；浏览器不支持时会给出提示，不影响文字聊天。语音能力不经过后端，也不消耗方舟额度。

## 页面设置

页面右上角（清空对话左侧）有齿轮按钮 **⚙**，点开可动态修改运行时配置，保存在浏览器本地：

| 字段 | 说明 | 默认值 |
|---|---|---|
| 服务地址（后端 API） | 聊天请求的后端地址；留空 = 与页面同源 | （空，同源） |
| API Key | 火山方舟 API Key | 空（回退到后端环境变量） |
| 模型 / 接入点 ID | 方舟推理接入点 ID | `ep-20260615144919-r6gpx` |
| 方舟网关地址 | 上游方舟网关 | `https://ark.cn-beijing.volces.com/api/v3` |
| 自动朗读回复 | 回复完成后自动用系统语音朗读 | 关闭 |
| 朗读音色 | 系统普通话音色；可手动选择 | 自动（普通话） |

留空的项会回退到后端环境变量默认值。这些值随每次 `/api/chat` 请求发送，后端优先使用页面传入的值。

> 安全约束：**自定义网关地址时必须同时填写自己的 API Key**，否则后端拒绝请求，
> 避免把服务端环境变量里的 Key 发到请求方指定的地址。公开演示时不要配置共享 Key。

![AI 模型设置](docs/ai-model-settings.png)

> 设置面板示例：图中服务地址与 API Key 已打码。设置只保存在当前浏览器 localStorage，不会写入仓库。

## 接口

`POST /api/chat`，请求体 `{ "messages": [{ "role": "user"|"assistant", "content": "..." }] }`。除 `messages` 外，还可携带可选字段 `api_key`、`model`、`ark_base_url`（来自页面设置；留空则回退到服务端环境变量默认值）。服务端在头部拼上 `persona.txt` 作为 system，调用方舟 `/chat/completions`（`stream: true`），以 SSE 逐段返回：

```
data: {"delta":"嗨"}

data: {"delta":"，好久不见"}

data: [DONE]
```

出错时为 `data: {"error":"..."}` 再 `[DONE]`。上下文由前端把历史消息全量带上，服务端不存会话。

## 形象与第三方许可

- 鲸鱼娘精灵图来自 [tramington/dsh-web-ui](https://github.com/tramington/dsh-web-ui) 的 `packages/dsh-pet/assets/whale`，原作者 **zhu1090093659**，许可 **Apache-2.0**；本项目裁剪出 `avatar.webp` / `waving.webp` 用于界面。
- “蓝色大肥鱼 / 鲸鱼娘 / DeepSeek 娘”是社区二创形象，**非 DeepSeek 官方**。本项目仅作实训演示镜像。
- 完整来源、修改说明与参考资料见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)，Apache-2.0 全文见 [licenses/Apache-2.0.txt](licenses/Apache-2.0.txt)。

## 从原项目删掉的东西

- 前端：录音（recorder-core）、音频播放（AudioContext）、WebSocket 二进制协议、`Tel` / `Panel` / `AudioChatProvider` / `AudioChatServiceProvider`、voice_bot_service；语音输入/朗读改用浏览器 Web Speech API，未引入录音库。
- 后端：原项目 Python（arkitect）websocket 服务、Go 语音版（ASR/TTS 模拟、WS 协议）、`sauc_go` ASR demo；现在的 `backend-python/` 是新增的独立 HTTP/SSE 后端，不是原服务。
- 原 `live_voice_call/` 目录未在本仓库保留。

## 许可

- 本仓库代码以 MIT 许可发布，见 [LICENSE](LICENSE)。
- 项目最初从 `live_voice_call`（火山方舟语音通话 demo）改造而来；当前仓库中带上游版权头的
  模板文件已重写或移除。若发现遗漏的上游代码，请按上游许可处理并联系维护者。
- 第三方素材（鲸鱼娘精灵图等）的来源与许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
  与 [licenses/Apache-2.0.txt](licenses/Apache-2.0.txt)。
