import type { ContentBlock, TokenUsage } from "../llm/types.js";

export enum AgentStatus {
  IDLE = "idle",
  THINKING = "thinking",
  STREAMING = "streaming",
  TOOL_CALLING = "tool_calling",
  AWAITING_PERMISSION = "awaiting_permission",
  ERROR = "error",
}

export type AgentEvent =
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

export type AgentEventHandler = (event: AgentEvent) => void;

export interface AgentOptions {
  systemPrompt: string;
  maxTurns?: number;
  abortSignal?: AbortSignal;
}
