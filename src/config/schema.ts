import { z } from "zod/v4";

export const providerSchema = z.enum(["anthropic", "openai"]);
export type Provider = z.infer<typeof providerSchema>;

const providerConfigSchema = z.object({
  apiKey: z.string().optional(),
  model: z.string().default("claude-sonnet-4-20250514"),
  maxTokens: z.number().int().positive().default(8192),
  baseUrl: z.string().default("https://api.anthropic.com"),
});

const openaiConfigSchema = z.object({
  apiKey: z.string().optional(),
  model: z.string().default("gpt-4o"),
  maxTokens: z.number().int().positive().default(4096),
  baseUrl: z.string().default("https://api.openai.com/v1"),
});

const permissionsSchema = z.object({
  autoApprove: z.array(z.string()).default([]),
  alwaysDeny: z.array(z.string()).default([]),
});

export const configSchema = z.object({
  provider: providerSchema.default("anthropic"),
  anthropic: providerConfigSchema.default(() => ({
    model: "claude-sonnet-4-20250514",
    maxTokens: 8192,
    baseUrl: "https://api.anthropic.com",
  })),
  openai: openaiConfigSchema.default(() => ({
    model: "gpt-4o",
    maxTokens: 4096,
    baseUrl: "https://api.openai.com/v1",
  })),
  permissions: permissionsSchema.default(() => ({
    autoApprove: [],
    alwaysDeny: [],
  })),
  debug: z.boolean().default(false),
  sessionDir: z.string().optional(),
});

export type AppConfig = z.infer<typeof configSchema>;
