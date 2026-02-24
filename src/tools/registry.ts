import type { ToolDefinition, ToolResult, ToolContext } from "./types.js";
import { zodToJsonSchema } from "./schema.js";
import { DevAgentError, ErrorCode } from "../utils/errors.js";
import { logger } from "../utils/logger.js";

export interface ToolJsonSchema {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

export class ToolRegistry {
  private tools = new Map<string, ToolDefinition>();

  register(tool: ToolDefinition): void {
    if (this.tools.has(tool.name)) {
      logger.warn("ToolRegistry", `Overwriting existing tool: ${tool.name}`);
    }
    this.tools.set(tool.name, tool);
    logger.debug("ToolRegistry", `Registered tool: ${tool.name}`);
  }

  get(name: string): ToolDefinition | undefined {
    return this.tools.get(name);
  }

  getOrThrow(name: string): ToolDefinition {
    const tool = this.tools.get(name);
    if (!tool) {
      throw new DevAgentError(ErrorCode.TOOL_NOT_FOUND, `Tool not found: ${name}`);
    }
    return tool;
  }

  has(name: string): boolean {
    return this.tools.has(name);
  }

  list(): ToolDefinition[] {
    return Array.from(this.tools.values());
  }

  names(): string[] {
    return Array.from(this.tools.keys());
  }

  toJsonSchemas(): ToolJsonSchema[] {
    return this.list().map((tool) => ({
      name: tool.name,
      description: tool.description,
      input_schema: zodToJsonSchema(tool.inputSchema),
    }));
  }

  async execute(name: string, input: unknown, context: ToolContext): Promise<ToolResult> {
    const tool = this.getOrThrow(name);

    const parsed = tool.inputSchema.safeParse(input);
    if (!parsed.success) {
      throw new DevAgentError(
        ErrorCode.TOOL_VALIDATION_ERROR,
        `Invalid input for tool ${name}: ${parsed.error.message}`,
      );
    }

    try {
      return await tool.execute(parsed.data, context);
    } catch (err) {
      if (err instanceof DevAgentError) throw err;
      throw new DevAgentError(
        ErrorCode.TOOL_EXECUTION_ERROR,
        `Tool ${name} failed: ${err instanceof Error ? err.message : String(err)}`,
        err,
      );
    }
  }
}

export function createToolRegistry(): ToolRegistry {
  return new ToolRegistry();
}
