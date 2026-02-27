export enum ErrorCode {
  CONFIG_INVALID = "CONFIG_INVALID",
  CONFIG_MISSING = "CONFIG_MISSING",
  PROVIDER_ERROR = "PROVIDER_ERROR",
  PROVIDER_AUTH = "PROVIDER_AUTH",
  PROVIDER_RATE_LIMIT = "PROVIDER_RATE_LIMIT",
  TOOL_NOT_FOUND = "TOOL_NOT_FOUND",
  TOOL_EXECUTION_ERROR = "TOOL_EXECUTION_ERROR",
  TOOL_VALIDATION_ERROR = "TOOL_VALIDATION_ERROR",
  PERMISSION_DENIED = "PERMISSION_DENIED",
  SESSION_NOT_FOUND = "SESSION_NOT_FOUND",
  SESSION_CORRUPT = "SESSION_CORRUPT",
  AGENT_ABORTED = "AGENT_ABORTED",
  FILE_NOT_FOUND = "FILE_NOT_FOUND",
  FILE_READ_ERROR = "FILE_READ_ERROR",
  FILE_WRITE_ERROR = "FILE_WRITE_ERROR",
  COMMAND_TIMEOUT = "COMMAND_TIMEOUT",
  COMMAND_FAILED = "COMMAND_FAILED",
}

export class TRexError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "TRexError";
  }

  static config(message: string, cause?: unknown): TRexError {
    return new TRexError(ErrorCode.CONFIG_INVALID, message, cause);
  }

  static provider(message: string, cause?: unknown): TRexError {
    return new TRexError(ErrorCode.PROVIDER_ERROR, message, cause);
  }

  static tool(message: string, cause?: unknown): TRexError {
    return new TRexError(ErrorCode.TOOL_EXECUTION_ERROR, message, cause);
  }

  static permission(message: string): TRexError {
    return new TRexError(ErrorCode.PERMISSION_DENIED, message);
  }

  static fileNotFound(path: string): TRexError {
    return new TRexError(ErrorCode.FILE_NOT_FOUND, `File not found: ${path}`);
  }
}
