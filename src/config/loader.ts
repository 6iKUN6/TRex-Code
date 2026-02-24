import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";
import { configSchema, type AppConfig } from "./schema.js";
import { defaultConfig } from "./defaults.js";
import { DevAgentError, ErrorCode } from "../utils/errors.js";

const CONFIG_DIR = path.join(os.homedir(), ".dev-agent");
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");

export function loadConfig(overrides?: Partial<AppConfig>): AppConfig {
  let fileConfig: Record<string, unknown> = {};

  if (fs.existsSync(CONFIG_FILE)) {
    try {
      const raw = fs.readFileSync(CONFIG_FILE, "utf-8");
      fileConfig = JSON.parse(raw) as Record<string, unknown>;
    } catch (err) {
      throw new DevAgentError(ErrorCode.CONFIG_INVALID, `Failed to parse ${CONFIG_FILE}`, err);
    }
  }

  const envConfig: Record<string, unknown> = {};

  const anthropicKey = process.env["ANTHROPIC_API_KEY"];
  const openaiKey = process.env["OPENAI_API_KEY"];

  if (anthropicKey || openaiKey) {
    if (anthropicKey) {
      envConfig.anthropic = {
        ...(fileConfig.anthropic as Record<string, unknown> | undefined),
        apiKey: anthropicKey,
      };
    }
    if (openaiKey) {
      envConfig.openai = {
        ...(fileConfig.openai as Record<string, unknown> | undefined),
        apiKey: openaiKey,
      };
    }
  }

  const providerEnv = process.env["DEV_AGENT_PROVIDER"];
  if (providerEnv) {
    envConfig.provider = providerEnv;
  }

  const merged = { ...defaultConfig, ...fileConfig, ...envConfig, ...overrides };

  // Deep merge provider configs to avoid losing apiKey when overriding model/baseUrl
  if (overrides?.anthropic && envConfig.anthropic) {
    merged.anthropic = { ...envConfig.anthropic, ...overrides.anthropic };
  }
  if (overrides?.openai && envConfig.openai) {
    merged.openai = { ...envConfig.openai, ...overrides.openai };
  }

  const result = configSchema.safeParse(merged);
  if (!result.success) {
    throw new DevAgentError(
      ErrorCode.CONFIG_INVALID,
      `Invalid configuration: ${result.error.message}`,
    );
  }

  return result.data;
}

export function saveConfig(config: AppConfig): void {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
  }
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2) + "\n");
}
