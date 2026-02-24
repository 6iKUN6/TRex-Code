import Anthropic from "@anthropic-ai/sdk";
import type {
  LLMProvider,
  CompletionRequest,
  CompletionResponse,
  StreamEvent,
  LLMMessage,
  ContentBlock,
  StopReason,
  ModelInfo,
} from "../types.js";
import { toAnthropicTools } from "./tool-adapter.js";
import { parseAnthropicEvent } from "./stream-parser.js";
import { getThirdPartyModelsRegistry } from "./third-party-models.js";
import { logger } from "../../utils/logger.js";

export class AnthropicProvider implements LLMProvider {
  readonly name = "anthropic";
  readonly model: string;
  readonly baseUrl: string;
  private client: Anthropic;
  private maxTokens: number;
  private isThirdParty: boolean;

  constructor(config: { apiKey?: string; model: string; maxTokens: number; baseUrl?: string }) {
    this.model = config.model;
    this.maxTokens = config.maxTokens;
    this.baseUrl = config.baseUrl || "https://api.anthropic.com";

    // Detect third-party endpoints (non-anthropic.com)
    this.isThirdParty = !this.baseUrl.includes("api.anthropic.com");

    // Third-party APIs like MiniMax use Authorization header instead of x-api-key
    const headers: Record<string, string> = {};
    if (this.isThirdParty && config.apiKey) {
      headers["Authorization"] = `Bearer ${config.apiKey}`;
    }

    this.client = new Anthropic({
      apiKey: this.isThirdParty ? "dummy" : config.apiKey, // Use dummy for third-party to avoid SDK adding x-api-key
      baseURL: this.baseUrl || undefined,
      defaultHeaders: Object.keys(headers).length > 0 ? headers : undefined,
    });
  }

  async *stream(request: CompletionRequest): AsyncIterable<StreamEvent> {
    const messages = this.convertMessages(request.messages);
    const tools = request.tools ? toAnthropicTools(request.tools) : undefined;

    logger.debug("AnthropicProvider", "Starting stream", {
      model: this.model,
      messageCount: messages.length,
      toolCount: tools?.length ?? 0,
    });

    const stream = this.client.messages.stream({
      model: this.model,
      max_tokens: request.maxTokens ?? this.maxTokens,
      messages,
      system: request.systemPrompt,
      tools: tools as Anthropic.Tool[],
      temperature: request.temperature,
      stop_sequences: request.stopSequences,
    });

    // Track tool use blocks to emit tool_use_end events
    const toolBlocks = new Map<number, { id: string; jsonParts: string[] }>();

    for await (const event of stream) {
      // Track tool use blocks
      if (event.type === "content_block_start" && event.content_block.type === "tool_use") {
        toolBlocks.set(event.index, { id: event.content_block.id, jsonParts: [] });
      }

      if (event.type === "content_block_delta" && event.delta.type === "input_json_delta") {
        const block = toolBlocks.get(event.index);
        if (block) {
          block.jsonParts.push(event.delta.partial_json);
        }
      }

      if (event.type === "content_block_stop") {
        const block = toolBlocks.get(event.index);
        if (block) {
          const fullJson = block.jsonParts.join("");
          let input: unknown;
          try {
            input = JSON.parse(fullJson);
          } catch {
            input = {};
          }
          yield { type: "tool_use_end", id: block.id, input };
          toolBlocks.delete(event.index);
          continue;
        }
      }

      const parsed = parseAnthropicEvent(event);
      if (parsed) {
        yield parsed;
      }
    }
  }

  async complete(request: CompletionRequest): Promise<CompletionResponse> {
    const messages = this.convertMessages(request.messages);
    const tools = request.tools ? toAnthropicTools(request.tools) : undefined;

    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: request.maxTokens ?? this.maxTokens,
      messages,
      system: request.systemPrompt,
      tools: tools as Anthropic.Tool[],
      temperature: request.temperature,
      stop_sequences: request.stopSequences,
    });

    return {
      content: this.convertResponseContent(response.content),
      stopReason: response.stop_reason as StopReason,
      usage: {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
      },
    };
  }

  async countTokens(messages: LLMMessage[]): Promise<number> {
    const text = messages
      .map((m) => {
        if (typeof m.content === "string") return m.content;
        return m.content
          .map((b) => {
            if (b.type === "text") return b.text;
            if (b.type === "tool_use") return JSON.stringify(b.input);
            if (b.type === "tool_result") return b.output;
            return "";
          })
          .join(" ");
      })
      .join(" ");

    return Math.ceil(text.length / 4);
  }

  async listModels(): Promise<ModelInfo[]> {
    try {
      const response = await this.client.models.list();
      const models: ModelInfo[] = [];
      for await (const model of response) {
        models.push({
          id: model.id,
          name: model.display_name,
          created: model.created_at ? new Date(model.created_at).getTime() / 1000 : undefined,
          ownedBy: "anthropic",
        });
      }
      // Sort by created date descending (newest first)
      models.sort((a, b) => (b.created ?? 0) - (a.created ?? 0));
      return models;
    } catch (err) {
      logger.error("AnthropicProvider", "Failed to list models", err);

      // For third-party endpoints, check if we have registered models
      if (this.isThirdParty) {
        const registry = getThirdPartyModelsRegistry();
        const knownModels = registry.getModels(this.baseUrl);

        if (knownModels && knownModels.length > 0) {
          // Check if current model is in the list, if not add it
          const hasCurrentModel = knownModels.some(m => m.id === this.model);
          if (hasCurrentModel) {
            return knownModels;
          }
          return [...knownModels, { id: this.model, name: this.model, ownedBy: "custom" }];
        }

        // No registered models, fall back to configured model
        logger.warn("AnthropicProvider", "Third-party API does not support /models endpoint. Using configured model.");
        return [
          { id: this.model, name: this.model, ownedBy: "custom" },
        ];
      }
      // Return well-known models as fallback for official API
      return [
        { id: "claude-opus-4-20250514", name: "Claude Opus 4", ownedBy: "anthropic" },
        { id: "claude-sonnet-4-20250514", name: "Claude Sonnet 4", ownedBy: "anthropic" },
        { id: "claude-haiku-4-20250514", name: "Claude Haiku 4", ownedBy: "anthropic" },
        { id: "claude-3-5-sonnet-20241022", name: "Claude 3.5 Sonnet", ownedBy: "anthropic" },
        { id: "claude-3-5-haiku-20241022", name: "Claude 3.5 Haiku", ownedBy: "anthropic" },
      ];
    }
  }

  private convertMessages(messages: LLMMessage[]): Anthropic.MessageParam[] {
    return messages.map((msg) => {
      if (typeof msg.content === "string") {
        return { role: msg.role, content: msg.content };
      }

      const blocks: Anthropic.ContentBlockParam[] = msg.content.map((block) => {
        switch (block.type) {
          case "text":
            return { type: "text" as const, text: block.text };
          case "tool_use":
            return {
              type: "tool_use" as const,
              id: block.id,
              name: block.name,
              input: block.input as Record<string, unknown>,
            };
          case "tool_result":
            return {
              type: "tool_result" as const,
              tool_use_id: block.toolUseId,
              content: block.output,
              is_error: block.isError,
            };
        }
      });

      return { role: msg.role, content: blocks };
    });
  }

  private convertResponseContent(content: Anthropic.ContentBlock[]): ContentBlock[] {
    return content.map((block) => {
      if (block.type === "text") {
        return { type: "text" as const, text: block.text };
      }
      if (block.type === "tool_use") {
        return {
          type: "tool_use" as const,
          id: block.id,
          name: block.name,
          input: block.input,
        };
      }
      return { type: "text" as const, text: "" };
    });
  }
}
