import type { LLMProvider } from "./types.js";
import type { AppConfig } from "../config/schema.js";
import { AnthropicProvider } from "./anthropic/provider.js";
import { OpenAIProvider } from "./openai/provider.js";
import { DevAgentError, ErrorCode } from "../utils/errors.js";

export function createProvider(config: AppConfig): LLMProvider {
  switch (config.provider) {
    case "anthropic":
      return new AnthropicProvider({
        apiKey: config.anthropic.apiKey,
        model: config.anthropic.model,
        maxTokens: config.anthropic.maxTokens,
        baseUrl: config.anthropic.baseUrl,
      });

    case "openai":
      return new OpenAIProvider({
        apiKey: config.openai.apiKey,
        model: config.openai.model,
        maxTokens: config.openai.maxTokens,
        baseUrl: config.openai.baseUrl,
      });

    default:
      throw new DevAgentError(
        ErrorCode.CONFIG_INVALID,
        `Unknown provider: ${config.provider as string}`,
      );
  }
}

/**
 * Create a temporary provider just for listing models.
 * Useful for checking available models on a third-party endpoint before starting a session.
 */
export function createProviderForModelList(
  provider: "anthropic" | "openai",
  apiKey: string,
  baseUrl?: string,
): LLMProvider {
  if (provider === "anthropic") {
    return new AnthropicProvider({
      apiKey,
      model: "claude-sonnet-4-20250514",
      maxTokens: 1,
      baseUrl,
    });
  }
  return new OpenAIProvider({
    apiKey,
    model: "gpt-4o",
    maxTokens: 1,
    baseUrl,
  });
}
