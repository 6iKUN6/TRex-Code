import type Anthropic from "@anthropic-ai/sdk";
import type { StreamEvent } from "../types.js";

type AnthropicEvent = Anthropic.MessageStreamEvent;

export function parseAnthropicEvent(event: AnthropicEvent): StreamEvent | null {
  switch (event.type) {
    case "message_start":
      return { type: "message_start", messageId: event.message.id };

    case "content_block_start": {
      const block = event.content_block;
      if (block.type === "tool_use") {
        return { type: "tool_use_start", id: block.id, name: block.name };
      }
      return null;
    }

    case "content_block_delta": {
      const delta = event.delta;
      if (delta.type === "text_delta") {
        return { type: "text_delta", text: delta.text };
      }
      if (delta.type === "input_json_delta") {
        return {
          type: "tool_use_delta",
          id: `block_${event.index}`,
          partialJson: delta.partial_json,
        };
      }
      return null;
    }

    case "content_block_stop":
      return null;

    case "message_delta":
      return {
        type: "message_end",
        stopReason: mapStopReason(event.delta.stop_reason),
        usage: {
          inputTokens: 0,
          outputTokens: event.usage.output_tokens,
        },
      };

    default:
      return null;
  }
}

function mapStopReason(reason: string | null): StreamEvent & { type: "message_end" } extends { stopReason: infer R } ? R : never {
  switch (reason) {
    case "end_turn":
      return "end_turn";
    case "tool_use":
      return "tool_use";
    case "max_tokens":
      return "max_tokens";
    case "stop_sequence":
      return "stop_sequence";
    default:
      return "end_turn";
  }
}
