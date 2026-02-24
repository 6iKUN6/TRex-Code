import { createStore } from "zustand/vanilla";
import { AgentStatus } from "../agent/types.js";
import type { PermissionRequest } from "../permissions/types.js";
import type { PermissionDecision } from "../permissions/types.js";

export interface PendingPermission {
  request: PermissionRequest;
  resolve: (decision: PermissionDecision) => void;
}

export interface AgentState {
  status: AgentStatus;
  pendingPermission: PendingPermission | null;
  currentTurnTokens: { input: number; output: number };
  totalTokens: { input: number; output: number };
  error: Error | null;

  setStatus: (status: AgentStatus) => void;
  setPendingPermission: (pending: PendingPermission | null) => void;
  addTokenUsage: (input: number, output: number) => void;
  setError: (error: Error | null) => void;
  reset: () => void;
}

export const createAgentStore = () =>
  createStore<AgentState>((set) => ({
    status: AgentStatus.IDLE,
    pendingPermission: null,
    currentTurnTokens: { input: 0, output: 0 },
    totalTokens: { input: 0, output: 0 },
    error: null,

    setStatus(status: AgentStatus): void {
      set({ status });
    },

    setPendingPermission(pending: PendingPermission | null): void {
      set({ pendingPermission: pending });
    },

    addTokenUsage(input: number, output: number): void {
      set((state) => ({
        currentTurnTokens: {
          input: state.currentTurnTokens.input + input,
          output: state.currentTurnTokens.output + output,
        },
        totalTokens: {
          input: state.totalTokens.input + input,
          output: state.totalTokens.output + output,
        },
      }));
    },

    setError(error: Error | null): void {
      set({ error });
    },

    reset(): void {
      set({
        status: AgentStatus.IDLE,
        pendingPermission: null,
        currentTurnTokens: { input: 0, output: 0 },
        error: null,
      });
    },
  }));
