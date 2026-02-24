import type { LLMProvider, LLMMessage, ContentBlock, StreamEvent, ToolSchema } from "../llm/types.js";
import type { ToolRegistry } from "../tools/registry.js";
import type { PermissionManager } from "../permissions/manager.js";
import type { PermissionRequest } from "../permissions/types.js";
import { AgentStatus, type AgentEvent, type AgentEventHandler, type AgentOptions } from "./types.js";
import { logger } from "../utils/logger.js";
import { DevAgentError, ErrorCode } from "../utils/errors.js";

const MAX_TURNS_DEFAULT = 20;

export class AgentLoop {
  private provider: LLMProvider;
  private registry: ToolRegistry;
  private permissionManager: PermissionManager;
  private messages: LLMMessage[] = [];
  private status: AgentStatus = AgentStatus.IDLE;
  private handlers: AgentEventHandler[] = [];

  constructor(
    provider: LLMProvider,
    registry: ToolRegistry,
    permissionManager: PermissionManager,
  ) {
    this.provider = provider;
    this.registry = registry;
    this.permissionManager = permissionManager;
  }

  onEvent(handler: AgentEventHandler): () => void {
    this.handlers.push(handler);
    return () => {
      const idx = this.handlers.indexOf(handler);
      if (idx !== -1) this.handlers.splice(idx, 1);
    };
  }

  private emit(event: AgentEvent): void {
    for (const handler of this.handlers) {
      try {
        handler(event);
      } catch (err) {
        logger.error("AgentLoop", "Event handler error", err);
      }
    }
  }

  private setStatus(status: AgentStatus): void {
    this.status = status;
    this.emit({ type: "status_change", status });
  }

  getMessages(): LLMMessage[] {
    return [...this.messages];
  }

  setMessages(messages: LLMMessage[]): void {
    this.messages = messages;
  }

  async run(userMessage: string, options: AgentOptions): Promise<void> {
    const maxTurns = options.maxTurns ?? MAX_TURNS_DEFAULT;

    // Add user message
    this.messages.push({ role: "user", content: userMessage });

    for (let turn = 0; turn < maxTurns; turn++) {
      if (options.abortSignal?.aborted) {
        throw new DevAgentError(ErrorCode.AGENT_ABORTED, "Agent aborted");
      }

      this.setStatus(AgentStatus.STREAMING);

      const toolSchemas: ToolSchema[] = this.registry.toJsonSchemas();

      // Stream the response
      const assistantContent: ContentBlock[] = [];
      let currentText = "";
      const toolCalls = new Map<string, { id: string; name: string; jsonParts: string[] }>();

      try {
        for await (const event of this.provider.stream({
          messages: this.messages,
          systemPrompt: options.systemPrompt,
          tools: toolSchemas.length > 0 ? toolSchemas : undefined,
        })) {
          if (options.abortSignal?.aborted) {
            throw new DevAgentError(ErrorCode.AGENT_ABORTED, "Agent aborted");
          }

          this.handleStreamEvent(event, assistantContent, currentText, toolCalls);

          if (event.type === "text_delta") {
            currentText += event.text;
          }

          if (event.type === "message_end") {
            // Finalize any remaining text
            if (currentText) {
              assistantContent.push({ type: "text", text: currentText });
              this.emit({ type: "text_complete", text: currentText });
            }

            // Add assistant message
            this.messages.push({ role: "assistant", content: assistantContent });

            // If no tool calls, we're done
            if (event.stopReason !== "tool_use") {
              this.emit({ type: "turn_complete", stopReason: event.stopReason, usage: event.usage });
              this.setStatus(AgentStatus.IDLE);
              return;
            }
          }
        }
      } catch (err) {
        if (err instanceof DevAgentError && err.code === ErrorCode.AGENT_ABORTED) {
          this.setStatus(AgentStatus.IDLE);
          throw err;
        }
        const error = err instanceof Error ? err : new Error(String(err));
        this.emit({ type: "error", error });
        this.setStatus(AgentStatus.ERROR);
        throw err;
      }

      // Execute tool calls
      const toolResults: ContentBlock[] = [];
      const toolUseBlocks = assistantContent.filter((b) => b.type === "tool_use");

      for (const block of toolUseBlocks) {
        if (block.type !== "tool_use") continue;

        if (options.abortSignal?.aborted) {
          throw new DevAgentError(ErrorCode.AGENT_ABORTED, "Agent aborted");
        }

        this.setStatus(AgentStatus.TOOL_CALLING);

        const tool = this.registry.get(block.name);
        if (!tool) {
          toolResults.push({
            type: "tool_result",
            toolUseId: block.id,
            output: `Error: Unknown tool "${block.name}"`,
            isError: true,
          });
          continue;
        }

        // Check permissions
        const permissionRequest: PermissionRequest = {
          toolName: block.name,
          level: tool.permissionLevel,
          description: tool.describeAction?.(block.input) ?? `Execute ${block.name}`,
          input: block.input,
        };

        this.setStatus(AgentStatus.AWAITING_PERMISSION);
        this.emit({
          type: "permission_request",
          id: block.id,
          toolName: block.name,
          description: permissionRequest.description,
          input: block.input,
        });

        const permResult = await this.permissionManager.check(permissionRequest);

        this.emit({
          type: "permission_response",
          id: block.id,
          allowed: permResult.allowed,
        });

        if (!permResult.allowed) {
          toolResults.push({
            type: "tool_result",
            toolUseId: block.id,
            output: `Permission denied: ${permResult.reason ?? "User denied the action"}`,
            isError: true,
          });
          this.emit({
            type: "tool_call_complete",
            id: block.id,
            name: block.name,
            input: block.input,
            result: `Permission denied`,
            isError: true,
          });
          continue;
        }

        // Execute the tool
        this.setStatus(AgentStatus.TOOL_CALLING);

        try {
          const result = await this.registry.execute(block.name, block.input, {
            cwd: process.cwd(),
            abortSignal: options.abortSignal,
          });

          toolResults.push({
            type: "tool_result",
            toolUseId: block.id,
            output: result.output,
            isError: result.isError,
          });

          this.emit({
            type: "tool_call_complete",
            id: block.id,
            name: block.name,
            input: block.input,
            result: result.output,
            isError: result.isError,
          });
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : String(err);
          toolResults.push({
            type: "tool_result",
            toolUseId: block.id,
            output: `Error: ${errMsg}`,
            isError: true,
          });

          this.emit({
            type: "tool_call_complete",
            id: block.id,
            name: block.name,
            input: block.input,
            result: `Error: ${errMsg}`,
            isError: true,
          });
        }
      }

      // Add tool results as user message
      if (toolResults.length > 0) {
        this.messages.push({ role: "user", content: toolResults });
      }
    }

    // Max turns reached
    this.emit({ type: "turn_complete", stopReason: "max_turns" });
    this.setStatus(AgentStatus.IDLE);
  }

  private handleStreamEvent(
    event: StreamEvent,
    _assistantContent: ContentBlock[],
    _currentText: string,
    toolCalls: Map<string, { id: string; name: string; jsonParts: string[] }>,
  ): void {
    switch (event.type) {
      case "text_delta":
        this.emit({ type: "text_delta", text: event.text });
        break;

      case "tool_use_start":
        toolCalls.set(event.id, { id: event.id, name: event.name, jsonParts: [] });
        this.emit({ type: "tool_call_start", id: event.id, name: event.name });
        break;

      case "tool_use_delta": {
        const tc = toolCalls.get(event.id);
        if (tc) {
          tc.jsonParts.push(event.partialJson);
          this.emit({ type: "tool_call_input", id: event.id, partialJson: event.partialJson });
        }
        break;
      }

      case "tool_use_end": {
        const tc = toolCalls.get(event.id);
        if (tc) {
          _assistantContent.push({
            type: "tool_use",
            id: tc.id,
            name: tc.name,
            input: event.input,
          });
          toolCalls.delete(event.id);
        }
        break;
      }
    }
  }
}
