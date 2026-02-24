import OpenAI from "openai";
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
import { toOpenAITools } from "./tool-adapter.js";
import { parseOpenAIChunk, type OpenAIChatChunk } from "./stream-parser.js";
import { logger } from "../../utils/logger.js";

type OpenAIChatMessage = OpenAI.Chat.Completions.ChatCompletionMessageParam;

export class OpenAIProvider implements LLMProvider {
  readonly name = "openai";
  readonly model: string;
  readonly baseUrl: string;
  private client: OpenAI;
  private maxTokens: number;

  constructor(config: { apiKey?: string; model: string; maxTokens: number; baseUrl?: string }) {
    this.model = config.model;
    this.maxTokens = config.maxTokens;
    this.baseUrl = config.baseUrl || "https://api.openai.com/v1";
    this.client = new OpenAI({
      apiKey: config.apiKey,
      baseURL: config.baseUrl || undefined,
    });
  }

  async *stream(request: CompletionRequest): AsyncIterable<StreamEvent> {
    const messages = this.convertMessages(request.messages, request.systemPrompt);
    const tools = request.tools ? toOpenAITools(request.tools) : undefined;

    logger.debug("OpenAIProvider", "Starting stream", {
      model: this.model,
      messageCount: messages.length,
    });

    const stream = await this.client.chat.completions.create({
      model: this.model,
      max_tokens: request.maxTokens ?? this.maxTokens,
      messages,
      tools: tools?.length ? tools : undefined,
      temperature: request.temperature,
      stop: request.stopSequences,
      stream: true,
      stream_options: { include_usage: true },
    });

    const messageId = `msg_${Date.now()}`;
    yield { type: "message_start", messageId };

    // Track tool calls for emitting tool_use_end
    const toolCallJsonParts = new Map<string, { id: string; name: string; parts: string[] }>();

    for await (const chunk of stream) {
      const events = parseOpenAIChunk(chunk as unknown as OpenAIChatChunk, messageId);

      for (const event of events) {
        if (event.type === "tool_use_start") {
          toolCallJsonParts.set(event.id, { id: event.id, name: event.name, parts: [] });
        }

        if (event.type === "tool_use_delta") {
          const tc = toolCallJsonParts.get(event.id);
          if (tc) {
            tc.parts.push(event.partialJson);
          }
        }

        // On message_end, emit tool_use_end for all tracked tool calls
        if (event.type === "message_end") {
          for (const [, tc] of toolCallJsonParts) {
            const fullJson = tc.parts.join("");
            let input: unknown;
            try {
              input = JSON.parse(fullJson);
            } catch {
              input = {};
            }
            yield { type: "tool_use_end", id: tc.id, input };
          }
        }

        yield event;
      }
    }
  }

  async complete(request: CompletionRequest): Promise<CompletionResponse> {
    const messages = this.convertMessages(request.messages, request.systemPrompt);
    const tools = request.tools ? toOpenAITools(request.tools) : undefined;

    const response = await this.client.chat.completions.create({
      model: this.model,
      max_tokens: request.maxTokens ?? this.maxTokens,
      messages,
      tools: tools?.length ? tools : undefined,
      temperature: request.temperature,
      stop: request.stopSequences,
    });

    const choice = response.choices[0]!;

    return {
      content: this.convertResponseContent(choice.message),
      stopReason: this.mapFinishReason(choice.finish_reason),
      usage: {
        inputTokens: response.usage?.prompt_tokens ?? 0,
        outputTokens: response.usage?.completion_tokens ?? 0,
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
          name: model.id,
          created: model.created,
          ownedBy: model.owned_by,
        });
      }
      // Sort by created date descending (newest first)
      models.sort((a, b) => (b.created ?? 0) - (a.created ?? 0));
      return models;
    } catch (err) {
      logger.error("OpenAIProvider", "Failed to list models", err);
      throw new Error(
        `Failed to fetch models from ${this.baseUrl}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  private convertMessages(messages: LLMMessage[], systemPrompt?: string): OpenAIChatMessage[] {
    const result: OpenAIChatMessage[] = [];

    if (systemPrompt) {
      result.push({ role: "system", content: systemPrompt });
    }

    for (const msg of messages) {
      if (typeof msg.content === "string") {
        result.push({ role: msg.role, content: msg.content });
        continue;
      }

      if (msg.role === "assistant") {
        const textParts = msg.content.filter((b) => b.type === "text");
        const toolUseParts = msg.content.filter((b) => b.type === "tool_use");

        const assistantMsg: OpenAI.Chat.Completions.ChatCompletionAssistantMessageParam = {
          role: "assistant",
          content: textParts.length > 0 ? textParts.map((b) => b.text).join("") : null,
        };

        if (toolUseParts.length > 0) {
          assistantMsg.tool_calls = toolUseParts.map((b) => ({
            id: b.id,
            type: "function" as const,
            function: {
              name: b.name,
              arguments: JSON.stringify(b.input),
            },
          }));
        }

        result.push(assistantMsg);
      } else {
        // User messages — check for tool_result blocks
        const toolResults = msg.content.filter((b) => b.type === "tool_result");
        const textBlocks = msg.content.filter((b) => b.type === "text");

        for (const tr of toolResults) {
          result.push({
            role: "tool",
            tool_call_id: tr.toolUseId,
            content: tr.output,
          });
        }

        if (textBlocks.length > 0) {
          result.push({
            role: "user",
            content: textBlocks.map((b) => b.text).join("\n"),
          });
        }
      }
    }

    return result;
  }

  private convertResponseContent(
    message: OpenAI.Chat.Completions.ChatCompletionMessage,
  ): ContentBlock[] {
    const blocks: ContentBlock[] = [];

    if (message.content) {
      blocks.push({ type: "text", text: message.content });
    }

    if (message.tool_calls) {
      for (const tc of message.tool_calls) {
        if (tc.type !== "function") continue;
        const funcCall = tc as OpenAI.Chat.Completions.ChatCompletionMessageToolCall & { type: "function"; function: { name: string; arguments: string } };
        let input: unknown;
        try {
          input = JSON.parse(funcCall.function.arguments);
        } catch {
          input = {};
        }
        blocks.push({
          type: "tool_use",
          id: funcCall.id,
          name: funcCall.function.name,
          input,
        });
      }
    }

    return blocks;
  }

  private mapFinishReason(reason: string | null): StopReason {
    switch (reason) {
      case "stop":
        return "end_turn";
      case "tool_calls":
        return "tool_use";
      case "length":
        return "max_tokens";
      default:
        return "end_turn";
    }
  }
}
