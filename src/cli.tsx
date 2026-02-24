import React from "react";
import { render } from "ink";
import { Command } from "commander";
import { App } from "./app/App.js";
import { loadConfig } from "./config/loader.js";
import { createProviderForModelList } from "./llm/provider-factory.js";
import { logger } from "./utils/logger.js";
import type { Provider } from "./config/schema.js";

// Handle models subcommand separately
const args = process.argv.slice(2);
if (args[0] === "models") {
  // Remove 'models' from args so commander doesn't complain
  process.argv = process.argv.slice(0, 2).concat(args.slice(1));
  // Parse just the models subcommand options
  const modelsProgram = new Command();
  modelsProgram
    .option("-p, --provider <provider>", "LLM provider (anthropic or openai)", "anthropic")
    .option("-u, --base-url <url>", "Custom API base URL")
    .option("-k, --api-key <key>", "API key (overrides env var)");

  modelsProgram.parse(process.argv);
  const options = modelsProgram.opts();

  const providerName = (options.provider ?? "anthropic") as Provider;

  let apiKey = options.apiKey;
  if (!apiKey) {
    apiKey =
      providerName === "anthropic"
        ? process.env["ANTHROPIC_API_KEY"]
        : process.env["OPENAI_API_KEY"];
  }

  if (!apiKey) {
    console.error(
      `Error: No API key found. Set ${providerName === "anthropic" ? "ANTHROPIC_API_KEY" : "OPENAI_API_KEY"} or use --api-key`,
    );
    process.exit(1);
  }

  const providerType = providerName === "anthropic" ? "anthropic" : "openai";
  const provider = createProviderForModelList(providerType, apiKey, options.baseUrl);

  (async () => {
    try {
      const displayUrl = options.baseUrl ?? (providerName === "anthropic" ? "api.anthropic.com" : "api.openai.com");
      console.log(`Fetching models from ${displayUrl}...\n`);
      const models = await provider.listModels();

      if (models.length === 0) {
        console.log("No models found.");
        process.exit(0);
      }

      console.log(`Found ${models.length} models:\n`);
      for (const model of models) {
        const name = model.name && model.name !== model.id ? ` (${model.name})` : "";
        const owner = model.ownedBy ? ` [${model.ownedBy}]` : "";
        console.log(`  ${model.id}${name}${owner}`);
      }
      console.log(
        `\nUse: dev-agent -p ${providerName} -m <model-id>${options.baseUrl ? ` -u ${options.baseUrl}` : ""}`,
      );
    } catch (err) {
      console.error("Error:", err instanceof Error ? err.message : String(err));
      process.exit(1);
    }
  })();
} else {
  // Main app
  const program = new Command();

  program
    .name("dev-agent")
    .description("AI coding assistant for the terminal")
    .version("0.1.0")
    .option("-p, --provider <provider>", "LLM provider (anthropic or openai)")
    .option("-m, --model <model>", "Model name to use")
    .option("-u, --base-url <url>", "Custom API base URL (for third-party platforms)")
    .option("-d, --debug", "Enable debug logging")
    .option("--resume <session>", "Resume a previous session");

  program.parse(process.argv);
  const options = program.opts();

  const overrides: Record<string, unknown> = {};

  if (options.provider) {
    overrides.provider = options.provider as Provider;
  }

  const providerName = (options.provider ?? "anthropic") as Provider;

  if (options.model || options.baseUrl) {
    const providerKey = providerName === "anthropic" ? "anthropic" : "openai";
    // Get existing config to preserve apiKey and other settings
    const existing = (overrides[providerKey] as Record<string, unknown> | undefined) ?? {};
    if (options.model) existing.model = options.model;
    if (options.baseUrl) existing.baseUrl = options.baseUrl;
    // Keep apiKey if already set in overrides
    if (existing.apiKey) {
      // apiKey is already there, keep it
    }
    overrides[providerKey] = existing;
  }

  if (options.debug) {
    overrides.debug = true;
  }

  try {
    const config = loadConfig(overrides);

    if (config.debug) {
      logger.enable();
    }

    logger.info("CLI", "Starting dev-agent", {
      provider: config.provider,
      model:
        config.provider === "anthropic"
          ? config.anthropic.model
          : config.openai.model,
      baseUrl:
        config.provider === "anthropic"
          ? config.anthropic.baseUrl
          : config.openai.baseUrl,
    });

    const { waitUntilExit } = render(React.createElement(App, { config }));

    waitUntilExit().then(() => {
      logger.info("CLI", "Exiting");
      logger.close();
      process.exit(0);
    });
  } catch (err) {
    console.error("Error:", err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
