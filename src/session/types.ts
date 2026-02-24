import type { LLMMessage } from "../llm/types.js";

export interface SessionFile {
  id: string;
  createdAt: string;
  updatedAt: string;
  provider: string;
  model: string;
  cwd: string;
  messages: LLMMessage[];
  metadata?: Record<string, unknown>;
}
