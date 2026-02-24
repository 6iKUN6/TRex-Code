import { createStore } from "zustand/vanilla";
import type { AppConfig } from "../config/schema.js";
import { defaultConfig } from "../config/defaults.js";

export interface ConfigState {
  config: AppConfig;
  setConfig: (config: AppConfig) => void;
  updateConfig: (partial: Partial<AppConfig>) => void;
}

export const createConfigStore = (initialConfig?: AppConfig) =>
  createStore<ConfigState>((set) => ({
    config: initialConfig ?? defaultConfig,

    setConfig(config: AppConfig): void {
      set({ config });
    },

    updateConfig(partial: Partial<AppConfig>): void {
      set((state) => ({ config: { ...state.config, ...partial } }));
    },
  }));
