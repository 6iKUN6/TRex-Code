import { useCallback } from "react";
import type { StoreApi } from "zustand";
import type { PermissionRequest } from "../../permissions/types.js";
import { PermissionDecision } from "../../permissions/types.js";
import type { AgentState, PendingPermission } from "../../store/agent.js";

interface UsePermissionOptions {
  agentStore: StoreApi<AgentState>;
}

export function usePermission({ agentStore }: UsePermissionOptions) {
  const createPrompter = useCallback(() => {
    return (request: PermissionRequest): Promise<PermissionDecision> => {
      return new Promise<PermissionDecision>((resolve) => {
        const pending: PendingPermission = { request, resolve };
        agentStore.getState().setPendingPermission(pending);
      });
    };
  }, [agentStore]);

  const respond = useCallback(
    (decision: PermissionDecision) => {
      const state = agentStore.getState();
      if (state.pendingPermission) {
        state.pendingPermission.resolve(decision);
        state.setPendingPermission(null);
      }
    },
    [agentStore],
  );

  return { createPrompter, respond };
}
