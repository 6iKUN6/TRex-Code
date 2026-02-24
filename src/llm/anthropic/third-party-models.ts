import type { ModelInfo } from "./types.js";

/**
 * Registry for third-party model providers.
 * Maps baseUrl patterns to known model lists.
 */
export class ThirdPartyModelsRegistry {
  private static instance: ThirdPartyModelsRegistry;
  private registries: Map<string, ModelInfo[]> = new Map();

  private constructor() {
    // Register default known third-party models
    this.registerDefaultModels();
  }

  static getInstance(): ThirdPartyModelsRegistry {
    if (!ThirdPartyModelsRegistry.instance) {
      ThirdPartyModelsRegistry.instance = new ThirdPartyModelsRegistry();
    }
    return ThirdPartyModelsRegistry.instance;
  }

  private registerDefaultModels(): void {
    // MiniMax Anthropic compatible API
    this.register("minimaxi.com", [
      { id: "MiniMax-M2.5", name: "MiniMax M2.5", ownedBy: "MiniMax" },
      { id: "MiniMax-M2", name: "MiniMax M2", ownedBy: "MiniMax" },
      { id: "MiniMax-M1", name: "MiniMax M1", ownedBy: "MiniMax" },
      { id: "MiniMax-Text-01", name: "MiniMax Text 01", ownedBy: "MiniMax" },
    ]);
  }

  /**
   * Register models for a baseUrl pattern.
   * The pattern can be a substring to match (e.g., "minimaxi.com")
   */
  register(pattern: string, models: ModelInfo[]): void {
    this.registries.set(pattern, models);
  }

  /**
   * Get models for a given baseUrl.
   * Returns the registered models if found, otherwise null.
   */
  getModels(baseUrl: string): ModelInfo[] | null {
    for (const [pattern, models] of this.registries.entries()) {
      if (baseUrl.includes(pattern)) {
        return models;
      }
    }
    return null;
  }

  /**
   * Check if a baseUrl has registered models.
   */
  hasModels(baseUrl: string): boolean {
    return this.getModels(baseUrl) !== null;
  }

  /**
   * Get all registered patterns.
   */
  getPatterns(): string[] {
    return Array.from(this.registries.keys());
  }
}

/**
 * Helper to get the third-party models registry.
 */
export function getThirdPartyModelsRegistry(): ThirdPartyModelsRegistry {
  return ThirdPartyModelsRegistry.getInstance();
}
