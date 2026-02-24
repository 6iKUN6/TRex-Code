import { PermissionLevel } from "../tools/types.js";

export enum PermissionDecision {
  ALLOW = "allow",
  DENY = "deny",
  ALLOW_ALWAYS = "allow_always",
}

export interface PermissionRequest {
  toolName: string;
  level: PermissionLevel;
  description: string;
  input: unknown;
}

export interface PermissionCheckResult {
  allowed: boolean;
  reason?: string;
}

export type PermissionPrompter = (request: PermissionRequest) => Promise<PermissionDecision>;
