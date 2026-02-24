export type StopReason = "end_turn" | "tool_use" | "max_tokens" | "stop_sequence";

export type StreamEvent =
  | { type: "text_delta"; text: string }
  | { type: "tool_use_start"; id: string; name: string }
  | { type: "tool_use_delta"; id: string; partialJson: string }
  | { type: "tool_use_end"; id: string; input: unknown }
  | { type: "message_start"; messageId: string }
  | { type: "message_end"; stopReason: StopReason; usage?: TokenUsage };

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

export type MessageRole = "user" | "assistant";

export interface TextContent {
  type: "text";
  text: string;
}

export interface ToolUseContent {
  type: "tool_use";
  id: string;
  name: string;
  input: unknown;
}

export interface ToolResultContent {
  type: "tool_result";
  toolUseId: string;
  output: string;
  isError?: boolean;
}

export type ContentBlock = TextContent | ToolUseContent | ToolResultContent;

export interface LLMMessage {
  role: MessageRole;
  content: ContentBlock[] | string;
}

export interface CompletionRequest {
  messages: LLMMessage[];
  systemPrompt?: string;
  tools?: ToolSchema[];
  maxTokens?: number;
  temperature?: number;
  stopSequences?: string[];
}

export interface CompletionResponse {
  content: ContentBlock[];
  stopReason: StopReason;
  usage: TokenUsage;
}

export interface ToolSchema {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

export interface ModelInfo {
  id: string;
  name?: string;
  created?: number;
  ownedBy?: string;
}

export interface LLMProvider {
  readonly name: string;
  readonly model: string;
  readonly baseUrl?: string;
  stream(request: CompletionRequest): AsyncIterable<StreamEvent>;
  complete(request: CompletionRequest): Promise<CompletionResponse>;
  countTokens(messages: LLMMessage[]): Promise<number>;
  listModels(): Promise<ModelInfo[]>;
}
