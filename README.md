# DevAgent

终端 AI 编程助手 — 支持自然语言对话、代码编辑、命令执行和工具调用的 CLI 工具。

## 快速开始

### 环境要求

- Node.js >= 20
- pnpm >= 10
- Anthropic 或 OpenAI API Key

### 安装与构建

```bash
pnpm install
pnpm build
```

### 运行

```bash
# 设置 API Key（二选一）
export ANTHROPIC_API_KEY="sk-ant-..."
export OPENAI_API_KEY="sk-..."

# 启动
node dist/cli.js

# 或者使用 pnpm 脚本
pnpm start
```

### 命令行参数

```
用法: dev-agent [选项] [命令]

选项:
  -V, --version              输出版本号
  -p, --provider <provider>  LLM 提供商 (anthropic 或 openai)
  -m, --model <model>        使用的模型名称
  -u, --base-url <url>       自定义 API 地址（用于第三方平台）
  -d, --debug                启用调试日志
  --resume <session>         恢复历史会话
  -h, --help                 显示帮助

子命令:
  models [选项]              列出当前提供商的可用模型
```

示例:

```bash
# 使用 Anthropic（默认）
node dist/cli.js

# 使用 OpenAI
node dist/cli.js -p openai

# 指定模型
node dist/cli.js -p anthropic -m claude-opus-4-20250514

# 使用自定义 API 地址（第三方平台）
node dist/cli.js -p openai -u https://api.minimax.chat/v1 -m MiniMax-M1

# 调试模式（日志写入 ~/.dev-agent/logs/）
node dist/cli.js -d
```

### 查看可用模型

```bash
# 列出 Anthropic 可用模型
node dist/cli.js models

# 列出 OpenAI 可用模型
node dist/cli.js models -p openai

# 列出第三方平台的可用模型
node dist/cli.js models -p openai -u https://api.minimax.chat/v1 -k YOUR_API_KEY
```

### 交互命令

在对话界面中可使用以下命令:

| 命令 | 说明 |
|------|------|
| `/model` | 打开模型选择器，查看并切换模型 |
| `/exit` | 退出程序 |
| `/clear` | 清空当前对话 |
| `Ctrl+C` | 取消当前操作 / 退出 |

### 文件引用

在消息中使用 `@文件路径` 可以将文件内容注入到对话上下文中:

```
请帮我重构 @src/utils/errors.ts 中的错误处理逻辑
```

## 配置

配置文件路径: `~/.dev-agent/config.json`

```json
{
  "provider": "anthropic",
  "anthropic": {
    "apiKey": "sk-ant-...",
    "model": "claude-sonnet-4-20250514",
    "maxTokens": 8192,
    "baseUrl": "https://api.anthropic.com"
  },
  "openai": {
    "apiKey": "sk-...",
    "model": "gpt-4o",
    "maxTokens": 4096,
    "baseUrl": "https://api.openai.com/v1"
  },
  "permissions": {
    "autoApprove": ["bash", "write_file"],
    "alwaysDeny": []
  },
  "debug": false
}
```

### 默认 API 地址

| 提供商 | 默认 baseUrl |
|--------|-------------|
| Anthropic | `https://api.anthropic.com` |
| OpenAI | `https://api.openai.com/v1` |

可以通过配置文件、命令行参数 `-u` 或环境变量覆盖。

### 配置优先级

1. 命令行参数（最高）
2. 环境变量（`ANTHROPIC_API_KEY`、`OPENAI_API_KEY`、`DEV_AGENT_PROVIDER`）
3. 配置文件 `~/.dev-agent/config.json`
4. 内置默认值（最低）

### 权限配置

- `autoApprove`: 自动批准的工具列表，跳过确认提示
- `alwaysDeny`: 始终拒绝的工具列表

## 使用第三方平台

DevAgent 支持两种第三方平台 API 兼容模式：
- **Anthropic 兼容**：设置 `provider` 为 `anthropic`，修改 `baseUrl`
- **OpenAI 兼容**：设置 `provider` 为 `openai`，修改 `baseUrl`

### MiniMax 示例

MiniMax 提供两种兼容模式：

**Anthropic 兼容模式（推荐，用于 Claude Code）**

```bash
# 使用 MiniMax 的 Anthropic 兼容接口
export ANTHROPIC_API_KEY="your-minimax-api-key"
node dist/cli.js -p anthropic -u https://api.minimaxi.com/anthropic
```

**OpenAI 兼容模式**

```bash
# 查看 MiniMax 可用模型
export OPENAI_API_KEY="your-minimax-api-key"
node dist/cli.js models -p openai -u https://api.minimax.chat/v1

# 使用 MiniMax 的模型
node dist/cli.js -p openai -u https://api.minimax.chat/v1 -m MiniMax-M1
```

**配置文件方式（Anthropic 兼容）**

```json
{
  "provider": "anthropic",
  "anthropic": {
    "apiKey": "your-minimax-api-key",
    "model": "claude-sonnet-4-20250514",
    "maxTokens": 8192,
    "baseUrl": "https://api.minimaxi.com/anthropic"
  }
}
```

### 其他兼容平台示例

| 平台 | baseUrl | 兼容模式 | 说明 |
|------|---------|---------|------|
| MiniMax | `https://api.minimaxi.com/anthropic` | Anthropic | Anthropic 兼容接口，推荐 Claude Code 使用 |
| MiniMax | `https://api.minimax.chat/v1` | OpenAI | OpenAI 兼容接口 |
| DeepSeek | `https://api.deepseek.com` | OpenAI | 使用 DeepSeek API Key |
| 硅基流动 (SiliconFlow) | `https://api.siliconflow.cn/v1` | 聚合多个开源模型 |
| Moonshot (Kimi) | `https://api.moonshot.cn/v1` | 使用 Moonshot API Key |
| 零一万物 (01.AI) | `https://api.lingyiwanwu.com/v1` | Yi 系列模型 |
| 智谱 (Zhipu) | `https://open.bigmodel.cn/api/paas/v4` | GLM 系列模型 |
| Groq | `https://api.groq.com/openai/v1` | 高速推理 |
| Together AI | `https://api.together.xyz/v1` | 开源模型托管 |

所有 OpenAI 兼容平台的使用方式相同:

```bash
# 1. 查看该平台支持的模型
node dist/cli.js models -p openai -u <platform-base-url> -k <your-api-key>

# 2. 使用指定模型启动
node dist/cli.js -p openai -u <platform-base-url> -m <model-id>
```

## 内置工具

| 工具名 | 权限级别 | 说明 |
|--------|---------|------|
| `read_file` | LOW | 读取文件内容，支持行号、偏移和限制 |
| `ls` | LOW | 列出目录内容，支持递归深度控制 |
| `glob` | LOW | 基于 glob 模式匹配文件 |
| `search` | LOW | 使用 ripgrep/grep 搜索代码 |
| `write_file` | HIGH | 写入或创建文件，显示 diff 预览 |
| `edit_file` | HIGH | 精确字符串替换编辑 |
| `bash` | HIGH | 执行 Shell 命令，支持超时控制 |

- **LOW** 权限: 只读操作，自动批准
- **HIGH** 权限: 写入/执行操作，需要用户确认（Y/N/A）

## 许可证

ISC
