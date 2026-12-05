<p align="center">
  <img src="client/public/assets/logo.svg" height="140" alt="WebChat" />
</p>

<h1 align="center">WebChat</h1>

<p align="center">
  基于 LibreChat 二次开发的自托管 AI 对话平台，参考 ChatGPT 网页版做了交互与本地化优化
</p>

---

**WebChat** is a self-hosted, multi-provider AI chat front-end built on top of
[LibreChat](https://github.com/LibreChat-AI/LibreChat). It keeps LibreChat's
Agents, MCP, Artifacts, file handling, web search and multi-user authentication,
and adds a set of ChatGPT-inspired UX refinements. The primary documentation
below is in Chinese.

## 简介

WebChat 不是从零实现的聊天应用，而是 LibreChat 的一个修改版：

- 上游：LibreChat `v0.8.9`（`main` @ `7b580c4`，2026-12-04）
- 许可：MIT（保留原 `LICENSE` 与版权声明）
- 本项目与 LibreChat 官方无隶属关系，问题请提交到本仓库，不要打扰上游

保留的核心能力：多模型/多端点、Agents 与工具、MCP、Artifacts、文件上传与检索、联网搜索、多用户注册与认证、会话分享与导出等。

## 相比上游的改动

### 参考 ChatGPT 的交互优化

- **模型选择器移入输入栏**：从页面顶部移到底部工具行，使用紧凑样式，选模型更顺手。
- **常驻「网络搜索」开关**：输入栏内一键开关，平台级搜索对所选模型生效（不依赖模型自身是否支持搜索）。
- **侧边栏「创建新对话」主按钮**：放在会话列表顶部，全宽高亮，不再只靠最左侧图标。
- **思考强度控制**：支持推理的模型在输入栏显示「低 / 中 / 高 / 最大」下拉，随对话生效。

### 配置与本地化

- **简体中文翻译补齐**：`zh-Hans` 由约 1.4k 键补齐到 5k+ 键（机器翻译，欢迎继续润色）。
- **会话标题跟随语言**：中文对话生成中文标题，而不是英文 title case。
- **管理员快速添加供应商**：模型下拉底部「添加模型 / API Key」，填写名称、协议（OpenAI / Anthropic 兼容）、Base URL、Key、模型列表即可；密钥经 Admin 配置加密存储，不需要手改 YAML。
- **记忆（Memory）支持**：通过 `memory` 配置块启用，输入栏工具面板可开关「记忆」，支持跨对话保存与引用。

> 这些改动直接写在源码里，不是插件。升级上游时需要重新合并；主要改动文件见文末。

## 快速开始

### 环境要求

- Node.js 24+
- npm
- MongoDB 7/8（必须）
- 可选：Meilisearch（会话搜索）、RAG API（文件检索）、Redis（多副本）
- 可选：Docker / Docker Compose

### 本地运行（不使用 Docker）

```bash
git clone https://github.com/EvansQi/webchat.git
cd webchat

cp .env.example .env
# 编辑 .env，至少填写：
#   CREDS_KEY / CREDS_IV
#   JWT_SECRET / JWT_REFRESH_SECRET
# 可用 openssl rand -hex 32 / openssl rand -hex 16 生成

npm ci
npm run frontend   # 构建 workspace 包与前端
npm run backend    # 生产模式，http://localhost:3080
```

确保本机 MongoDB 正在监听 `mongodb://127.0.0.1:27017`（可用 `MONGO_URI` 覆盖）。

开发模式（热更新）：

```bash
npm run build:packages
npm run backend:dev    # API :3080
npm run frontend:dev   # Vite :3090，代理 /api 到 3080
```

### Windows 桌面快捷方式

仓库自带两个 PowerShell 脚本：

- `scripts/start-webchat.ps1`：检查 MongoDB；后端已在运行就直接打开浏览器，否则以隐藏窗口启动后端。不会停止任何进程。
- `scripts/restart-webchat.ps1`：前端重新构建后使用；只停止监听 3080 且命令行确认为 LibreChat 的 node 进程，然后重新启动。

创建桌面快捷方式（PowerShell）：

```powershell
$repo = "C:\path\to\webchat"
$desktop = [Environment]::GetFolderPath('Desktop')
$ws = New-Object -ComObject WScript.Shell
$lnk = $ws.CreateShortcut((Join-Path $desktop 'WebChat.lnk'))
$lnk.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$lnk.Arguments = '-NoProfile -WindowStyle Hidden -File "' + $repo + '\scripts\start-webchat.ps1"'
$lnk.WorkingDirectory = $repo
$lnk.IconLocation = (Join-Path $repo 'client\public\assets\webchat.ico') + ',0'
$lnk.Description = '启动 WebChat (LibreChat)'
$lnk.Save()
```

### Docker

```bash
cp .env.example .env
# 填写密钥后
docker compose up -d
```

默认 compose 使用预构建镜像，不会挂载 `librechat.yaml`；需要自定义端点时请自行添加 override 挂载。

### 配置模型端点

```bash
cp librechat.example.yaml librechat.yaml
```

在 `librechat.yaml` 的 `endpoints.custom` 下添加任意 OpenAI / Anthropic 兼容端点，例如：

```yaml
version: 1.3.19
cache: true
endpoints:
  custom:
    - name: 'MyProvider'
      apiKey: '${MY_PROVIDER_API_KEY}'
      baseURL: 'https://api.example.com/v1'
      models:
        default: ['model-a', 'model-b']
        fetch: true
```

然后把 `MY_PROVIDER_API_KEY` 写进 `.env`。也可以登录管理员账号后，在模型下拉底部使用「添加模型 / API Key」直接添加。

## MCP 工具（可选）

在 `librechat.yaml` 的 `mcpServers` 下可以挂 MCP 服务器。常用的两个：

```yaml
mcpServers:
  playwright:
    type: stdio
    command: npx
    args: ['-y', '@playwright/mcp@latest', '--headless', '--isolated']
    timeout: 120000
  github:
    type: streamable-http
    url: 'https://api.githubcopilot.com/mcp/'
    # GitHub 远程 MCP 会声明 OAuth；使用 PAT 时必须显式关闭自动探测
    requiresOAuth: false
    headers:
      Authorization: 'Bearer ${GITHUB_MCP_TOKEN}'
    timeout: 120000
```

- Playwright MCP 提供导航、点击、输入、截图等浏览器工具
- GitHub MCP 使用 PAT：在 `.env` 填 `GITHUB_MCP_TOKEN=...`，然后在对话里选择 `github` 服务器
- 在输入框 `+` 的 **MCP Servers** 中选择服务器，或在 Agent Builder 里挂载

## 安全与隐私

本仓库**不包含**任何个人密钥、对话数据或运行时数据：

- `.env`、`librechat.yaml`、`logs/`、`uploads/`、`data-node/`、`meili_data*/`、`client/dist/` 等均在 `.gitignore` 中
- 仓库中没有 MongoDB 数据；会话、文件、记忆只存在于你自己的部署中
- 管理员通过界面添加的 API Key 由服务端加密后写入 Admin 配置
- 提交前可用 `git status --ignored` 与 `git check-ignore -v .env` 复查

**请勿**把 `.env`、`librechat.yaml`、导出的对话或数据库备份提交到公开仓库。

## 目录与主要改动文件

```
client/src/components/Chat/Menus/Endpoints/ModelSelector.tsx   # 模型选择器紧凑模式
client/src/components/Chat/Menus/Endpoints/QuickProviderDialog.tsx  # 快速添加供应商
client/src/components/Chat/Input/Composer/Bar.tsx              # 输入栏模型/搜索/推理强度
client/src/components/Chat/Input/Composer/SearchToggle.tsx    # 常驻网络搜索开关
client/src/components/UnifiedSidebar/ConversationsSection.tsx  # 侧边栏新建对话主按钮
client/src/locales/zh-Hans/translation.json                    # 中文翻译补齐
packages/api/src/endpoints/custom/initialize.ts                # custom endpoint 标题提示词
packages/api/src/endpoints/anthropic/llm.ts                    # 原生 web_search max_uses
```

## 许可与致谢

本项目基于 [LibreChat](https://github.com/LibreChat-AI/LibreChat)（MIT License）修改，原始版权归 LibreChat 作者及贡献者所有。修改部分同样以 MIT License 发布，详见 [LICENSE](./LICENSE)。

感谢 LibreChat 社区提供的完整自托管聊天基础设施。
