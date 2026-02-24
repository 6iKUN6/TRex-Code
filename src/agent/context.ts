import * as fs from "node:fs";
import * as path from "node:path";
import { execSync } from "node:child_process";

export interface AgentContext {
  cwd: string;
  gitBranch?: string;
  gitStatus?: string;
  directoryStructure: string;
}

export function collectContext(cwd: string): AgentContext {
  const ctx: AgentContext = {
    cwd,
    directoryStructure: getDirectoryStructure(cwd),
  };

  try {
    ctx.gitBranch = execSync("git rev-parse --abbrev-ref HEAD", { cwd, encoding: "utf-8" }).trim();
    ctx.gitStatus = execSync("git status --short", { cwd, encoding: "utf-8" }).trim();
  } catch {
    // Not a git repo, that's fine
  }

  return ctx;
}

export function buildSystemPrompt(ctx: AgentContext): string {
  const parts: string[] = [
    "You are DevAgent, an AI coding assistant running in a terminal.",
    "You help users with software engineering tasks by reading files, editing code, running commands, and searching codebases.",
    "",
    "## Environment",
    `- Working directory: ${ctx.cwd}`,
  ];

  if (ctx.gitBranch) {
    parts.push(`- Git branch: ${ctx.gitBranch}`);
  }

  if (ctx.gitStatus) {
    parts.push(`- Git status:\n${ctx.gitStatus}`);
  }

  parts.push("");
  parts.push("## Directory structure");
  parts.push(ctx.directoryStructure);
  parts.push("");
  parts.push("## Guidelines");
  parts.push("- Read files before editing them.");
  parts.push("- Use search to find relevant code before making changes.");
  parts.push("- Explain what you're doing and why.");
  parts.push("- When editing, use minimal targeted changes.");
  parts.push("- Ask for clarification if the request is ambiguous.");

  return parts.join("\n");
}

function getDirectoryStructure(cwd: string, depth = 2): string {
  const lines: string[] = [];
  walkDir(cwd, depth, 0, lines, "");
  return lines.slice(0, 100).join("\n");
}

function walkDir(dir: string, maxDepth: number, currentDepth: number, lines: string[], prefix: string): void {
  if (currentDepth >= maxDepth || lines.length >= 100) return;

  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }

  const filtered = entries
    .filter((e) => !e.name.startsWith(".") && e.name !== "node_modules" && e.name !== "dist")
    .sort((a, b) => {
      if (a.isDirectory() && !b.isDirectory()) return -1;
      if (!a.isDirectory() && b.isDirectory()) return 1;
      return a.name.localeCompare(b.name);
    });

  for (const entry of filtered) {
    if (lines.length >= 100) return;
    const isDir = entry.isDirectory();
    lines.push(`${prefix}${entry.name}${isDir ? "/" : ""}`);
    if (isDir) {
      walkDir(path.join(dir, entry.name), maxDepth, currentDepth + 1, lines, prefix + "  ");
    }
  }
}

export function resolveFileRef(ref: string, cwd: string): string | null {
  const resolved = path.isAbsolute(ref) ? ref : path.resolve(cwd, ref);
  if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
    return fs.readFileSync(resolved, "utf-8");
  }
  return null;
}

export function processUserMessage(message: string, cwd: string): string {
  // Resolve @file references in the user's message
  return message.replace(/@(\S+)/g, (match, filePath: string) => {
    const content = resolveFileRef(filePath, cwd);
    if (content) {
      return `\n<file path="${filePath}">\n${content}\n</file>`;
    }
    return match;
  });
}
