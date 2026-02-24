# DevAgent 开发文档

## 目录

- [项目架构](#项目架构)
- [目录结构](#目录结构)
- [技术栈](#技术栈)
- [核心模块详解](#核心模块详解)
- [数据流](#数据流)
- [关键接口](#关键接口)
- [自定义工具开发](#自定义工具开发)
- [自定义 LLM Provider](#自定义-llm-provider)
- [库 API 使用](#库-api-使用)
- [开发指南](#开发指南)

---

## 项目架构

```
┌─────────────────────────────────────────────────────┐
│                     CLI (commander)                  │
│                      cli.tsx                         │
└──────────────────────┬──────────────────────────────┘
                       │
┌──────────────────────▼──────────────────────────────┐
│                   App.tsx (Ink)                       │
│  ┌─────────────┐ ┌──────────┐ ┌──────────────────┐  │
│  │ MessageList │ │ InputBox │ │ PermissionPrompt │  │
│  │ StatusBar   │ │ Spinner  │ │ ToolCallDisplay  │  │
│  └─────────────┘ └──────────┘ └──────────────────┘  │
└──────────────────────┬──────────────────────────────┘
                       │
┌──────────────────────▼──────────────────────────────┐
│              Zustand Stores (状态层)                  │
│  ┌───────────┐ ┌────────────┐ ┌──────────────────┐  │
│  │ messages  │ │   agent    │ │     config       │  │
│  └───────────┘ └────────────┘ └──────────────────┘  │
└──────────────────────┬──────────────────────────────┘
                       │
┌──────────────────────▼──────────────────────────────┐
│                  Agent Loop (核心)                    │
│         observe → think → act → result               │
│                                                      │
│  ┌──────────┐  ┌──────────────┐  ┌───────────────┐  │
│  │ LLM 调用 │  │ 工具执行      │  │ 权限检查       │  │
│  └────┬─────┘  └──────┬───────┘  └───────┬───────┘  │
└───────┼───────────────┼──────────────────┼──────────┘
        │               │                  │
┌───────▼────┐  ┌───────▼───────┐  ┌──────▼────────┐
│ LLMProvider│  │ ToolRegistry  │  │ Permission    │
│ (适配器)    │  │ (工具注册表)   │  │ Manager       │
├────────────┤  ├───────────────┤  └───────────────┘
│ Anthropic  │  │ read_file     │
│ OpenAI     │  │ write_file    │
└────────────┘  │ edit_file     │
                │ bash / search │
                │ ls / glob     │
                └───────────────┘
```

### 架构设计原则

| 决策 | 选择 | 理由 |
|------|------|------|
| LLM 抽象 | 适配器模式 + 统一 `StreamEvent` | Provider 解析与业务逻辑解耦 |
| 工具 Schema | Zod 定义，边界处转 JSON Schema | 内部类型安全，API 标准格式 |
| Agent Loop vs React | 独立异步函数，通过 Zustand 通信 | 可独立测试，不依赖 React 生命周期 |
| 权限流 | 基于 Promise: Loop 等待，UI 解决 | Agent Loop 在 UI 渲染提示时干净暂停 |
| 流式 Markdown | 流式时仅解析完整行，结束时完整解析 | 防止部分 Markdown 渲染错误 |
| Diff 渲染 | Unified diff（行内，非并排） | 终端标准格式，布局简洁 |

---

## 目录结构

```
src/
  cli.tsx                          # 入口: commander 参数解析 → Ink 渲染
  index.ts                         # 库导出

  app/
    App.tsx                        # 根 Ink 组件，组装全部 UI 和逻辑
    hooks/
      useAgent.ts                  # 运行 Agent Loop，桥接 Zustand Store
      usePermission.ts             # 权限提示交互流

  ui/components/
    MessageList.tsx                # 消息列表
    MessageBubble.tsx              # 单条消息气泡（user/assistant/tool）
    InputBox.tsx                   # 文本输入框（Enter 提交）
    StatusBar.tsx                  # 底部状态栏: 模型、token 用量、状态
    Spinner.tsx                    # 加载指示器
    ToolCallDisplay.tsx            # 工具调用 + 结果展示
    FileDiffView.tsx               # Unified diff 渲染（绿色/红色）
    PermissionPrompt.tsx           # Y/N/A 权限确认
    MarkdownRenderer.tsx           # 流式安全的 Markdown 渲染
    ErrorBoundary.tsx              # React 错误边界

  agent/
    loop.ts                        # 核心 Agent 循环
    types.ts                       # AgentStatus, AgentEvent 类型
    context.ts                     # 上下文收集器（cwd, git, @file 引用）

  llm/
    types.ts                       # 统一 LLMProvider 接口、StreamEvent、LLMMessage
    provider-factory.ts            # 根据配置创建 Provider
    anthropic/
      provider.ts                  # AnthropicProvider 实现
      stream-parser.ts             # Anthropic SSE → 统一 StreamEvent
      tool-adapter.ts              # 工具 Schema → Anthropic 格式
    openai/
      provider.ts                  # OpenAIProvider 实现
      stream-parser.ts             # OpenAI chunk → 统一 StreamEvent
      tool-adapter.ts              # 工具 Schema → OpenAI function 格式

  tools/
    types.ts                       # ToolDefinition<T>, PermissionLevel, ToolResult
    registry.ts                    # ToolRegistry: 注册、查找、Schema 生成
    schema.ts                      # Zod → JSON Schema 转换
    built-in/                      # 7 个内置工具实现
      read-file.ts / write-file.ts / edit-file.ts
      bash.ts / search.ts / ls.ts / glob.ts

  permissions/
    types.ts                       # PermissionLevel, PermissionDecision
    manager.ts                     # 权限检查、提示、缓存
    policies.ts                    # 工具默认权限策略

  store/
    messages.ts                    # Zustand: 对话消息 + 流式文本
    agent.ts                       # Zustand: Agent 状态、待处理权限
    config.ts                      # Zustand: 运行时配置

  config/
    schema.ts                      # Zod 配置 Schema
    defaults.ts                    # 默认配置值
    loader.ts                      # 加载配置（文件 + 环境变量）

  session/
    types.ts                       # SessionFile 类型定义
    persistence.ts                 # 会话保存/加载/列出/删除

  utils/
    errors.ts                      # DevAgentError, ErrorCode 枚举
    logger.ts                      # 基于文件的调试日志（不输出到 stdout）
    token-counter.ts               # js-tiktoken Token 计数
    diff.ts                        # Diff 生成工具函数
    git.ts                         # Git 状态/分支工具函数
```

---

## 技术栈

| 类别 | 技术 | 版本 | 用途 |
|------|------|------|------|
| 语言 | TypeScript | 5.x (strict) | 全项目类型安全 |
| 运行时 | Node.js | >= 20 | 运行环境 |
| 包管理 | pnpm | >= 10 | 依赖管理 |
| 终端 UI | Ink 5 + React 18 | 5.x / 18.x | 声明式终端界面 |
| 构建 | tsup | 8.x | ESM 输出，快速构建 |
| 状态管理 | Zustand | 5.x | 轻量响应式状态 |
| 校验 | Zod | 4.x | 配置和工具输入校验 |
| LLM SDK | @anthropic-ai/sdk, openai | 0.78+, 6.x | 模型 API 调用 |
| CLI | Commander | 14.x | 命令行参数解析 |
| Diff | diff | 8.x | 文件差异比较 |
| Markdown | marked + marked-terminal | 17.x | 终端 Markdown 渲染 |
| Token | js-tiktoken | 1.x | Token 计数 |
| 文件搜索 | fast-glob | 3.x | Glob 模式匹配 |

---

## 核心模块详解

### 1. Agent Loop (`agent/loop.ts`)

Agent Loop 是整个系统的核心，负责协调 LLM 调用、工具执行和权限检查。

**执行流程:**

```
用户消息 → 添加到消息列表
         → 调用 LLM stream()
         → 流式接收响应
         → 如果 stopReason == "tool_use":
              → 提取工具调用
              → 检查权限（LOW 自动通过，HIGH 需要用户确认）
              → 执行工具
              → 将结果添加到消息列表
              → 回到 "调用 LLM stream()" 继续循环
         → 如果 stopReason == "end_turn":
              → 循环结束，回到 IDLE 状态
```

**关键参数:**

- `maxTurns`: 最大循环次数，默认 20，防止无限循环
- `abortSignal`: 支持用户通过 Ctrl+C 中断

**事件系统:**

AgentLoop 通过 `onEvent()` 注册回调，将内部状态变化通知给 UI 层:

```typescript
loop.onEvent((event: AgentEvent) => {
  switch (event.type) {
    case "status_change":    // 状态变更
    case "text_delta":       // 流式文本增量
    case "text_complete":    // 文本响应完成
    case "tool_call_start":  // 工具调用开始
    case "tool_call_input":  // 工具调用参数（流式）
    case "tool_call_complete": // 工具调用完成
    case "permission_request": // 请求权限
    case "permission_response": // 权限响应
    case "turn_complete":    // 本轮完成
    case "error":            // 错误
  }
});
```

### 2. LLM Provider (`llm/`)

采用适配器模式，将 Anthropic 和 OpenAI 的不同 API 统一为相同接口。

**统一流事件 `StreamEvent`:**

```typescript
type StreamEvent =
  | { type: "text_delta"; text: string }          // 文本片段
  | { type: "tool_use_start"; id; name }          // 工具调用开始
  | { type: "tool_use_delta"; id; partialJson }   // 工具参数 JSON 片段
  | { type: "tool_use_end"; id; input }            // 工具调用结束，完整输入
  | { type: "message_start"; messageId }           // 消息开始
  | { type: "message_end"; stopReason; usage? }    // 消息结束
```

每个 Provider 由三部分组成:

- `provider.ts` — 实现 `LLMProvider` 接口，管理 SDK 客户端
- `stream-parser.ts` — 将原生 SDK 事件转换为统一 `StreamEvent`
- `tool-adapter.ts` — 将内部工具 Schema 转换为 Provider 特定格式

### 3. 工具系统 (`tools/`)

**ToolDefinition 接口:**

```typescript
interface ToolDefinition<TInput> {
  name: string;                                    // 工具唯一名称
  description: string;                             // LLM 可见的描述
  inputSchema: z.ZodType<TInput>;                  // Zod 输入校验 Schema
  permissionLevel: PermissionLevel;                // LOW 或 HIGH
  describeAction?: (input: TInput) => string;      // 生成人可读的操作描述
  execute: (input: TInput, ctx: ToolContext) => Promise<ToolResult>;
}
```

**ToolRegistry 职责:**

- 注册/查找工具
- 将 Zod Schema 批量转换为 JSON Schema（供 LLM API 使用）
- 执行时自动校验输入参数
- 包装执行错误为 `DevAgentError`

**Zod → JSON Schema 转换 (`schema.ts`):**

由于 Zod v4 尚未提供官方的 JSON Schema 导出，项目内置了一个轻量转换器，支持:

- `ZodObject` → `{ type: "object", properties, required }`
- `ZodString` → `{ type: "string" }`
- `ZodNumber` → `{ type: "number" }`
- `ZodBoolean` → `{ type: "boolean" }`
- `ZodArray` → `{ type: "array", items }`
- `ZodOptional` → 解包内部类型
- `ZodDefault` → 解包内部类型 + `default` 字段
- `ZodEnum` → `{ type: "string", enum }`

### 4. 权限系统 (`permissions/`)

**权限级别:**

| 级别 | 行为 | 适用工具 |
|------|------|---------|
| `LOW` | 自动批准，无需用户确认 | read_file, ls, glob, search |
| `HIGH` | 需要用户确认 (Y/N/A) | write_file, edit_file, bash |

**决策流:**

```
检查 alwaysDeny 列表 → 拒绝
检查 LOW 权限 → 自动通过
检查 autoApprove 列表 → 自动通过
检查 会话内 alwaysAllowed → 自动通过
触发 UI 提示 → 用户选择:
  Y (Allow)       → 本次通过
  N (Deny)        → 本次拒绝
  A (Always)      → 记住并始终通过（仅本次会话）
```

### 5. 状态管理 (`store/`)

使用 Zustand vanilla store（非 React 绑定），确保 Agent Loop 可在 React 外部直接访问。UI 层通过 `useStore()` 订阅变化。

**messages store:**

- `messages[]` — 完整对话历史
- `toolCalls` — 活跃工具调用状态 Map
- `addUserMessage()` / `addAssistantMessage()` — 添加消息
- `appendStreamingText()` — 追加流式文本
- `toLLMMessages()` — 转换为 LLM API 消息格式

**agent store:**

- `status` — 当前 Agent 状态 (IDLE / STREAMING / TOOL_CALLING / AWAITING_PERMISSION / ERROR)
- `pendingPermission` — 待处理的权限请求（包含 Promise resolve 函数）
- `totalTokens` — 累计 Token 用量

### 6. 上下文收集 (`agent/context.ts`)

启动 Agent 时自动收集:

- 当前工作目录 (`cwd`)
- Git 分支名和 `git status`
- 目录结构（2 层深度，排除 node_modules / .git / dist）
- 消息中的 `@file` 引用解析

这些信息被组装为 System Prompt 传递给 LLM。

### 7. 会话持久化 (`session/`)

会话以 JSON 格式保存到 `~/.dev-agent/history/<uuid>.json`。

```typescript
interface SessionFile {
  id: string;          // UUID
  createdAt: string;   // ISO 时间戳
  updatedAt: string;
  provider: string;    // 使用的 Provider 名称
  model: string;       // 使用的模型
  cwd: string;         // 工作目录
  messages: LLMMessage[];  // 完整对话记录
}
```

提供 `saveSession()` / `loadSession()` / `listSessions()` / `deleteSession()` 四个操作。

---

## 数据流

### 用户发送消息的完整流程

```
1. InputBox 捕获键入 → onSubmit(text)
2. useAgent.sendMessage(text)
   2a. processUserMessage() — 解析 @file 引用
   2b. messagesStore.addUserMessage() — 添加用户消息
   2c. messagesStore.addAssistantMessage() — 创建空的助手消息占位
   2d. collectContext() + buildSystemPrompt() — 构建系统提示
   2e. agentLoop.run(text, options) — 启动 Agent 循环

3. AgentLoop.run()
   3a. 将用户消息加入内部消息列表
   3b. 调用 provider.stream({ messages, systemPrompt, tools })
   3c. 遍历 StreamEvent:
       - text_delta → emit("text_delta") → messagesStore.appendStreamingText()
       - tool_use_start → emit("tool_call_start") → messagesStore.addToolCall()
       - tool_use_end → 收集完整工具输入
       - message_end → 检查 stopReason

   3d. 如果 stopReason == "tool_use":
       - 遍历工具调用
       - permissionManager.check() → 可能暂停等待用户决策
       - registry.execute() → 执行工具
       - emit("tool_call_complete")
       - 将工具结果加入消息列表
       - 回到步骤 3b

   3e. 如果 stopReason == "end_turn":
       - emit("turn_complete") → agentStore 更新 Token 用量
       - 设置状态为 IDLE

4. UI 通过 Zustand 订阅自动重新渲染
```

### 权限提示流

```
AgentLoop                    PermissionManager              UI
   │                              │                          │
   │── check(request) ──────────→│                          │
   │                              │── prompter(request) ───→│
   │                              │   (返回 Promise)         │
   │                              │                          │
   │   [Loop 在此暂停]             │   [Promise pending]      │── PermissionPrompt 渲染
   │                              │                          │
   │                              │                          │← 用户按 Y/N/A
   │                              │←── resolve(decision) ───│
   │←── { allowed } ─────────────│                          │
   │                              │                          │
   │   [Loop 继续执行]             │                          │
```

---

## 关键接口

### LLMProvider

```typescript
interface LLMProvider {
  readonly name: string;     // "anthropic" | "openai"
  readonly model: string;    // 模型标识符

  // 流式补全，返回 AsyncIterable
  stream(request: CompletionRequest): AsyncIterable<StreamEvent>;

  // 非流式补全
  complete(request: CompletionRequest): Promise<CompletionResponse>;

  // Token 计数（近似值）
  countTokens(messages: LLMMessage[]): Promise<number>;
}
```

### CompletionRequest

```typescript
interface CompletionRequest {
  messages: LLMMessage[];       // 对话消息列表
  systemPrompt?: string;        // 系统提示
  tools?: ToolSchema[];         // 可用工具 JSON Schema
  maxTokens?: number;           // 最大输出 Token
  temperature?: number;         // 温度参数
  stopSequences?: string[];     // 停止序列
}
```

### LLMMessage

```typescript
interface LLMMessage {
  role: "user" | "assistant";
  content: ContentBlock[] | string;
}

type ContentBlock =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: unknown }
  | { type: "tool_result"; toolUseId: string; output: string; isError?: boolean };
```

### ToolDefinition

```typescript
interface ToolDefinition<TInput> {
  name: string;
  description: string;
  inputSchema: z.ZodType<TInput>;
  permissionLevel: PermissionLevel;
  describeAction?: (input: TInput) => string;
  execute: (input: TInput, context: ToolContext) => Promise<ToolResult>;
}

interface ToolResult {
  output: string;           // 返回给 LLM 的文本输出
  isError?: boolean;        // 是否为错误结果
  metadata?: Record<string, unknown>;  // 附加元数据（不发送给 LLM）
}
```

### AgentEvent

```typescript
type AgentEvent =
  | { type: "status_change"; status: AgentStatus }
  | { type: "text_delta"; text: string }
  | { type: "text_complete"; text: string }
  | { type: "tool_call_start"; id: string; name: string }
  | { type: "tool_call_input"; id: string; partialJson: string }
  | { type: "tool_call_complete"; id: string; name: string; input: unknown; result: string; isError?: boolean }
  | { type: "permission_request"; id: string; toolName: string; description: string; input: unknown }
  | { type: "permission_response"; id: string; allowed: boolean }
  | { type: "turn_complete"; stopReason: string; usage?: TokenUsage }
  | { type: "error"; error: Error };
```

---

## 自定义工具开发

### 步骤

1. 在 `src/tools/built-in/` 下创建新文件
2. 定义 Zod Schema 和 `ToolDefinition`
3. 在 `App.tsx` 的 registry 中注册

### 示例: 创建一个 HTTP 请求工具

```typescript
// src/tools/built-in/http-fetch.ts
import { z } from "zod/v4";
import { PermissionLevel, type ToolDefinition } from "../types.js";

const inputSchema = z.object({
  url: z.string().describe("要请求的 URL"),
  method: z.enum(["GET", "POST"]).default("GET"),
});

type Input = z.infer<typeof inputSchema>;

export const httpFetchTool: ToolDefinition<Input> = {
  name: "http_fetch",
  description: "发送 HTTP 请求并返回响应内容",
  inputSchema,
  permissionLevel: PermissionLevel.HIGH,

  describeAction(input) {
    return `${input.method} ${input.url}`;
  },

  async execute(input, _context) {
    const res = await fetch(input.url, { method: input.method });
    const text = await res.text();
    return {
      output: `HTTP ${res.status}\n\n${text.slice(0, 5000)}`,
      metadata: { status: res.status },
    };
  },
};
```

然后在 `App.tsx` 中注册:

```typescript
import { httpFetchTool } from "../tools/built-in/http-fetch.js";

// 在 registry useMemo 中添加:
reg.register(httpFetchTool);
```

### 工具开发要点

- `inputSchema` 的 `.describe()` 会影响 LLM 对参数的理解
- `describeAction()` 用于权限提示中的人可读描述
- `execute()` 抛出的错误会被 ToolRegistry 自动包装为 `DevAgentError`
- `context.cwd` 提供当前工作目录
- `context.abortSignal` 用于支持用户中断

---

## 自定义 LLM Provider

实现 `LLMProvider` 接口即可接入任意模型 API。

```typescript
import type { LLMProvider, CompletionRequest, StreamEvent } from "dev-agent";

class MyProvider implements LLMProvider {
  readonly name = "my-provider";
  readonly model = "my-model";

  async *stream(request: CompletionRequest): AsyncIterable<StreamEvent> {
    yield { type: "message_start", messageId: "msg_1" };
    yield { type: "text_delta", text: "Hello" };
    yield { type: "message_end", stopReason: "end_turn" };
  }

  async complete(request: CompletionRequest) {
    return {
      content: [{ type: "text" as const, text: "Hello" }],
      stopReason: "end_turn" as const,
      usage: { inputTokens: 10, outputTokens: 1 },
    };
  }

  async countTokens() {
    return 0;
  }
}
```

要集成到 CLI 中，修改 `provider-factory.ts` 添加新的 case 即可。

---

## 库 API 使用

DevAgent 同时导出为库，可以在其他项目中编程使用:

```typescript
import {
  AgentLoop,
  ToolRegistry,
  PermissionManager,
  AnthropicProvider,
  readFileTool,
  lsTool,
  globTool,
  searchTool,
  writeFileTool,
  editFileTool,
  bashTool,
} from "dev-agent";

// 1. 创建 Provider
const provider = new AnthropicProvider({
  apiKey: process.env.ANTHROPIC_API_KEY,
  model: "claude-sonnet-4-20250514",
  maxTokens: 8192,
});

// 2. 创建工具注册表
const registry = new ToolRegistry();
registry.register(readFileTool);
registry.register(lsTool);
registry.register(writeFileTool);
// ... 注册更多工具

// 3. 创建权限管理器（自动批准所有工具，适合脚本场景）
const permissions = new PermissionManager(
  ["read_file", "ls", "write_file", "edit_file", "bash", "glob", "search"],
  [],
);

// 4. 创建 Agent 并运行
const agent = new AgentLoop(provider, registry, permissions);

agent.onEvent((event) => {
  if (event.type === "text_delta") {
    process.stdout.write(event.text);
  }
  if (event.type === "tool_call_complete") {
    console.log(`\n[Tool: ${event.name}] ${event.result.slice(0, 100)}`);
  }
});

await agent.run("请列出当前目录的文件", {
  systemPrompt: "你是一个编程助手。",
});
```

### 主要导出

| 导出 | 类型 | 说明 |
|------|------|------|
| `AgentLoop` | class | 核心 Agent 循环 |
| `ToolRegistry` | class | 工具注册表 |
| `PermissionManager` | class | 权限管理器 |
| `AnthropicProvider` | class | Anthropic LLM 适配器 |
| `OpenAIProvider` | class | OpenAI LLM 适配器 |
| `createProvider` | function | 根据配置创建 Provider |
| `loadConfig` / `saveConfig` | function | 配置加载/保存 |
| `readFileTool` ... `bashTool` | object | 7 个内置工具定义 |
| `DevAgentError` | class | 自定义错误类 |
| `ErrorCode` | enum | 错误代码枚举 |
| `AgentStatus` | enum | Agent 状态枚举 |

---

## 开发指南

### 常用命令

```bash
# 安装依赖
pnpm install

# 构建
pnpm build

# 监听模式构建
pnpm dev

# 类型检查（不生成产物）
pnpm typecheck

# 运行
pnpm start

# 运行测试
pnpm test

# 监听模式测试
pnpm test:watch
```

### 添加新的内置工具

1. 在 `src/tools/built-in/` 创建文件
2. 导出 `ToolDefinition` 对象
3. 在 `src/app/App.tsx` 的 `registry` useMemo 中注册
4. 在 `src/index.ts` 中添加导出
5. 可选: 在 `src/permissions/policies.ts` 中设置默认策略

### 添加新的 LLM Provider

1. 在 `src/llm/` 下创建新目录
2. 实现三个文件: `provider.ts`, `stream-parser.ts`, `tool-adapter.ts`
3. 在 `src/llm/provider-factory.ts` 中添加 case
4. 在 `src/config/schema.ts` 中扩展配置 Schema
5. 在 `src/index.ts` 中添加导出

### 错误处理

所有模块内部错误统一使用 `DevAgentError`:

```typescript
import { DevAgentError, ErrorCode } from "../utils/errors.js";

// 使用静态工厂方法
throw DevAgentError.fileNotFound("/path/to/file");
throw DevAgentError.tool("工具执行失败", originalError);
throw DevAgentError.provider("API 调用失败", apiError);
throw DevAgentError.permission("用户拒绝操作");

// 或直接构造
throw new DevAgentError(ErrorCode.CONFIG_INVALID, "配置无效", cause);
```

### 调试

启用 debug 模式后，日志写入 `~/.dev-agent/logs/dev-agent-<pid>.log`:

```bash
node dist/cli.js -d

# 查看日志
tail -f ~/.dev-agent/logs/dev-agent-*.log
```

日志组件标识示例:
- `CLI` — 启动/退出
- `AgentLoop` — 循环状态
- `AnthropicProvider` / `OpenAIProvider` — LLM 调用
- `ToolRegistry` — 工具注册/执行
- `PermissionManager` — 权限决策

### 文件结构约定

- 每个工具一个文件，导出一个 `xxxTool` 对象
- 每个 Provider 一个目录，包含 `provider.ts`, `stream-parser.ts`, `tool-adapter.ts`
- Store 文件导出 `createXxxStore` 工厂函数
- UI 组件使用函数式组件 + hooks
- 类型文件命名为 `types.ts`，放在对应模块目录下
