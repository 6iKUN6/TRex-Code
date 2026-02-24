import type { StreamEvent, StopReason } from "../types.js";

// OpenAI streaming chunk type (simplified)
export interface OpenAIChatChunk {
  id: string;
  choices: Array<{
    index: number;
    delta: {
      role?: string;
      content?: string | null;
      tool_calls?: Array<{
        index: number;
        id?: string;
        function?: {
          name?: string;
          arguments?: string;
        };
      }>;
    };
    finish_reason: string | null;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  } | null;
}

export function parseOpenAIChunk(chunk: OpenAIChatChunk, messageId: string): StreamEvent[] {
  const events: StreamEvent[] = [];
  const choice = chunk.choices[0];

  if (!choice) return events;

  const delta = choice.delta;

  // Text content
  if (delta.content) {
    events.push({ type: "text_delta", text: delta.content });
  }

  // Tool calls
  if (delta.tool_calls) {
    for (const tc of delta.tool_calls) {
      if (tc.id && tc.function?.name) {
        events.push({ type: "tool_use_start", id: tc.id, name: tc.function.name });
      }
      if (tc.function?.arguments) {
        events.push({
          type: "tool_use_delta",
          id: tc.id ?? `call_${tc.index}`,
          partialJson: tc.function.arguments,
        });
      }
    }
  }

  // Finish reason
  if (choice.finish_reason) {
    events.push({
      type: "message_end",
      stopReason: mapFinishReason(choice.finish_reason),
      usage: chunk.usage
        ? {
            inputTokens: chunk.usage.prompt_tokens,
            outputTokens: chunk.usage.completion_tokens,
          }
        : undefined,
    });
  }

  return events;
}

function mapFinishReason(reason: string): StopReason {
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
