# 工作区上下文链接功能规划

## 背景

当前 `dev-agent` 已通过 `process.cwd()` 感知当前目录，但存在以下问题：

1. `process.cwd()` 在每次消息发送时动态调用，没有"锁定"工作区概念
2. 无法指定不同于启动目录的工程路径
3. 没有工程级别的自定义上下文注入（类似 CLAUDE.md）
4. 状态栏未显示当前工作区路径

## 三种工作区绑定方式

| 方式 | 触发条件 | 描述 |
|------|---------|------|
| **方案 C（自动）** | 在工程目录下直接启动 | 类 Claude Code 体验，启动目录即工作区，零配置 |
| **方案 A（显式）** | `--workspace <path>` | 指定任意工程目录，适合在其他目录启动 |
| **方案 B（配置）** | `.dev-agent/context.md` | 工程内放置上下文文件，自动注入 system prompt |

## 核心设计

### 数据流

```
cli.tsx
  → workspace = resolve(options.workspace || process.cwd())   ← 启动时一次性捕获
  → config.workspace = workspace
  → App({ config })
    → useAgent({ workspace })
      → collectContext(workspace)            // 目录结构 + git 信息
      → loadProjectContext(workspace)        // .dev-agent/context.md
      → buildSystemPrompt(ctx)              // 生成 system prompt
      → processUserMessage(input, workspace) // @file 解析
      → loop.run(input, { workspace })       // 工具调用 cwd
```

**关键原则**：`workspace` 在 CLI 启动时捕获一次，全链路传递，不再动态调用 `process.cwd()`。

---

## 变更文件清单

### 1. `src/config/schema.ts`

添加可选的 `workspace` 字段：

```typescript
export const configSchema = z.object({
  // ...existing fields...
  workspace: z.string().optional(),
});
```

### 2. `src/cli.tsx`

添加 `-w, --workspace <path>` 选项，启动时解析为绝对路径：

```typescript
program
  .option("-w, --workspace <path>", "Project workspace directory (default: current directory)")

// 在 loadConfig 前：
const workspace = path.resolve(options.workspace ?? process.cwd());
overrides.workspace = workspace;
```

### 3. `src/agent/context.ts`

扩展 `AgentContext` 接口，新增 `loadProjectContext` 函数：

```typescript
export interface AgentContext {
  cwd: string;
  gitBranch?: string;
  gitStatus?: string;
  directoryStructure: string;
  projectContext?: string;    // 新增：来自 .dev-agent/context.md
}

export function loadProjectContext(workspace: string): string | undefined {
  const contextPath = path.join(workspace, ".dev-agent", "context.md");
  if (fs.existsSync(contextPath)) {
    return fs.readFileSync(contextPath, "utf-8");
  }
  return undefined;
}
```

更新 `buildSystemPrompt`，若存在 `projectContext` 则追加：

```
## Project Context
<.dev-agent/context.md 的内容>
```

### 4. `src/agent/types.ts`

`AgentOptions` 添加 `workspace` 字段：

```typescript
export interface AgentOptions {
  systemPrompt: string;
  workspace?: string;         // 新增
  maxTurns?: number;
  abortSignal?: AbortSignal;
}
```

### 5. `src/agent/loop.ts`（第 197 行）

工具执行时使用传入的 workspace：

```typescript
// Before:
cwd: process.cwd(),

// After:
cwd: options.workspace ?? process.cwd(),
```

### 6. `src/app/hooks/useAgent.ts`

- `UseAgentOptions` 添加 `workspace: string`
- `sendMessage` 中用 `workspace` 替换所有 `process.cwd()`

```typescript
const processedInput = processUserMessage(userInput, workspace);
const ctx = { ...collectContext(workspace), projectContext: loadProjectContext(workspace) };
const systemPrompt = buildSystemPrompt(ctx);
await loop.run(processedInput, { systemPrompt, workspace, ... });
```

### 7. `src/app/App.tsx`

从 `config.workspace` 取出 workspace，传给 `useAgent`：

```typescript
const workspace = currentConfig.workspace ?? process.cwd();
const { sendMessage, abort } = useAgent({
  provider, registry, permissionManager,
  messagesStore, agentStore,
  workspace,                   // 新增
});
```

### 8. `src/ui/components/StatusBar.tsx`（可选增强）

状态栏显示工作区路径（取末两级，防止过长）：

```
anthropic/claude-sonnet-4-6 | Ready | tokens: 1.2k | ~/projects/my-app
```

Props 增加 `workspace?: string`。

---

## `.dev-agent/context.md` 文件格式

在工程根目录创建 `.dev-agent/context.md`，内容为自由格式 Markdown：

```markdown
# My Project

这是一个基于 Next.js 的电商应用，使用 Prisma + PostgreSQL。

## 目录约定
- API 路由在 src/app/api/
- 数据变更使用 server actions
- 所有 DB 查询通过 src/lib/db.ts

## 重要规则
- 不要直接修改 generated/ 目录下的文件
- 提交前运行 pnpm lint
```

---

## 方案 C 的实现原理

方案 C 不需要额外代码——只要方案 A 的链路打通后，天然具备：

- 用户在 `/home/user/my-project` 执行 `dev-agent`
- CLI 自动 `workspace = process.cwd() = /home/user/my-project`
- 目录结构、git 信息、context.md 全部基于该路径注入
- 所有工具调用（read_file、write_file、bash 等）都在该目录下执行
- 状态栏显示 `my-project`，体验与 Claude Code 一致

---

## 验证清单

- [ ] 在测试工程目录执行 `dev-agent`，状态栏显示正确的工作区路径
- [ ] 执行 `dev-agent --workspace /other/path`，context 切换到指定目录
- [ ] 在工程根目录创建 `.dev-agent/context.md`，启动后询问项目信息，验证内容已注入
- [ ] 使用 `@relative/file.ts` 语法，相对路径基于 workspace 解析正确
- [ ] 让 agent 执行 `write_file`，文件写入到 workspace 下的正确位置
- [ ] `/clear` 后 workspace 保持不变
