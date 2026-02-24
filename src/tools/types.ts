import type { z } from "zod/v4";

export enum PermissionLevel {
  LOW = "low",
  HIGH = "high",
}

export interface ToolContext {
  cwd: string;
  abortSignal?: AbortSignal;
}

export interface ToolResult {
  output: string;
  isError?: boolean;
  metadata?: Record<string, unknown>;
}

export interface ToolDefinition<TInput = any> {
  name: string;
  description: string;
  inputSchema: z.ZodType<TInput>;
  permissionLevel: PermissionLevel;
  describeAction?: (input: TInput) => string;
  execute: (input: TInput, context: ToolContext) => Promise<ToolResult>;
}
