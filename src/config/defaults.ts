import type { AppConfig } from "./schema.js";

export const defaultConfig: AppConfig = {
  provider: "anthropic",
  anthropic: {
    model: "claude-sonnet-4-20250514",
    maxTokens: 8192,
    baseUrl: "https://api.anthropic.com",
  },
  openai: {
    model: "gpt-4o",
    maxTokens: 4096,
    baseUrl: "https://api.openai.com/v1",
  },
  permissions: {
    autoApprove: [],
    alwaysDeny: [],
  },
  debug: false,
};
