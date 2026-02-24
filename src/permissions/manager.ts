import { PermissionLevel } from "../tools/types.js";
import {
  PermissionDecision,
  type PermissionRequest,
  type PermissionCheckResult,
  type PermissionPrompter,
} from "./types.js";
import { DevAgentError, ErrorCode } from "../utils/errors.js";
import { logger } from "../utils/logger.js";

export class PermissionManager {
  private alwaysAllowed = new Set<string>();
  private autoApprove: Set<string>;
  private alwaysDeny: Set<string>;
  private prompter: PermissionPrompter | null = null;

  constructor(autoApprove: string[] = [], alwaysDeny: string[] = []) {
    this.autoApprove = new Set(autoApprove);
    this.alwaysDeny = new Set(alwaysDeny);
  }

  setPrompter(prompter: PermissionPrompter): void {
    this.prompter = prompter;
  }

  async check(request: PermissionRequest): Promise<PermissionCheckResult> {
    if (this.alwaysDeny.has(request.toolName)) {
      logger.info("PermissionManager", `Denied (always deny): ${request.toolName}`);
      return { allowed: false, reason: "Tool is in always-deny list" };
    }

    if (request.level === PermissionLevel.LOW) {
      logger.debug("PermissionManager", `Auto-approved (low permission): ${request.toolName}`);
      return { allowed: true };
    }

    if (this.autoApprove.has(request.toolName) || this.alwaysAllowed.has(request.toolName)) {
      logger.debug("PermissionManager", `Auto-approved (config/session): ${request.toolName}`);
      return { allowed: true };
    }

    if (!this.prompter) {
      throw new DevAgentError(
        ErrorCode.PERMISSION_DENIED,
        `No permission prompter set and tool ${request.toolName} requires HIGH permission`,
      );
    }

    const decision = await this.prompter(request);

    switch (decision) {
      case PermissionDecision.ALLOW:
        logger.info("PermissionManager", `User allowed: ${request.toolName}`);
        return { allowed: true };
      case PermissionDecision.ALLOW_ALWAYS:
        logger.info("PermissionManager", `User allowed always: ${request.toolName}`);
        this.alwaysAllowed.add(request.toolName);
        return { allowed: true };
      case PermissionDecision.DENY:
        logger.info("PermissionManager", `User denied: ${request.toolName}`);
        return { allowed: false, reason: "User denied permission" };
    }
  }
}
