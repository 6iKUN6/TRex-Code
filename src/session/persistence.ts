import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";
import * as crypto from "node:crypto";
import type { LLMMessage } from "../llm/types.js";
import type { SessionFile } from "./types.js";
import { DevAgentError, ErrorCode } from "../utils/errors.js";

const DEFAULT_SESSION_DIR = path.join(os.homedir(), ".dev-agent", "history");

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function saveSession(
  messages: LLMMessage[],
  opts: {
    provider: string;
    model: string;
    cwd: string;
    sessionDir?: string;
    sessionId?: string;
  },
): string {
  const sessionDir = opts.sessionDir ?? DEFAULT_SESSION_DIR;
  ensureDir(sessionDir);

  const id = opts.sessionId ?? crypto.randomUUID();
  const now = new Date().toISOString();

  const session: SessionFile = {
    id,
    createdAt: now,
    updatedAt: now,
    provider: opts.provider,
    model: opts.model,
    cwd: opts.cwd,
    messages,
  };

  const filePath = path.join(sessionDir, `${id}.json`);

  // Check if updating existing session
  if (fs.existsSync(filePath)) {
    try {
      const existing = JSON.parse(fs.readFileSync(filePath, "utf-8")) as SessionFile;
      session.createdAt = existing.createdAt;
    } catch {
      // ignore
    }
  }

  fs.writeFileSync(filePath, JSON.stringify(session, null, 2));
  return id;
}

export function loadSession(sessionId: string, sessionDir?: string): SessionFile {
  const dir = sessionDir ?? DEFAULT_SESSION_DIR;
  const filePath = path.join(dir, `${sessionId}.json`);

  if (!fs.existsSync(filePath)) {
    throw new DevAgentError(ErrorCode.SESSION_NOT_FOUND, `Session not found: ${sessionId}`);
  }

  try {
    const raw = fs.readFileSync(filePath, "utf-8");
    return JSON.parse(raw) as SessionFile;
  } catch (err) {
    throw new DevAgentError(ErrorCode.SESSION_CORRUPT, `Failed to load session: ${sessionId}`, err);
  }
}

export function listSessions(sessionDir?: string): SessionFile[] {
  const dir = sessionDir ?? DEFAULT_SESSION_DIR;

  if (!fs.existsSync(dir)) {
    return [];
  }

  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json"));

  const sessions: SessionFile[] = [];
  for (const file of files) {
    try {
      const raw = fs.readFileSync(path.join(dir, file), "utf-8");
      sessions.push(JSON.parse(raw) as SessionFile);
    } catch {
      // Skip corrupt files
    }
  }

  return sessions.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function deleteSession(sessionId: string, sessionDir?: string): void {
  const dir = sessionDir ?? DEFAULT_SESSION_DIR;
  const filePath = path.join(dir, `${sessionId}.json`);

  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}
