import * as fs from "node:fs";
import * as path from "node:path";
import { z } from "zod/v4";
import { PermissionLevel, type ToolDefinition } from "../types.js";

const inputSchema = z.object({
  path: z.string().describe("Directory path to list"),
  depth: z.number().int().min(1).max(5).default(1).describe("Depth of recursion (1-5)"),
});

type Input = z.infer<typeof inputSchema>;

function listDir(dirPath: string, depth: number, currentDepth: number, prefix: string): string[] {
  const results: string[] = [];

  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return [`${prefix}[error reading directory]`];
  }

  entries.sort((a, b) => {
    if (a.isDirectory() && !b.isDirectory()) return -1;
    if (!a.isDirectory() && b.isDirectory()) return 1;
    return a.name.localeCompare(b.name);
  });

  for (const entry of entries) {
    if (entry.name.startsWith(".") && entry.name !== "..") continue;

    const isDir = entry.isDirectory();
    const icon = isDir ? "📁" : "📄";
    results.push(`${prefix}${icon} ${entry.name}${isDir ? "/" : ""}`);

    if (isDir && currentDepth < depth) {
      const subPath = path.join(dirPath, entry.name);
      results.push(...listDir(subPath, depth, currentDepth + 1, prefix + "  "));
    }
  }

  return results;
}

export const lsTool: ToolDefinition<Input> = {
  name: "ls",
  description: "List directory contents with optional depth for recursive listing. Directories are shown first, sorted alphabetically. Hidden files (starting with .) are excluded.",
  inputSchema,
  permissionLevel: PermissionLevel.LOW,

  describeAction(input) {
    return `List directory: ${input.path}`;
  },

  async execute(input, context) {
    const dirPath = path.isAbsolute(input.path) ? input.path : path.resolve(context.cwd, input.path);

    if (!fs.existsSync(dirPath)) {
      return { output: `Error: Directory not found: ${dirPath}`, isError: true };
    }

    const stat = fs.statSync(dirPath);
    if (!stat.isDirectory()) {
      return { output: `Error: Path is not a directory: ${dirPath}`, isError: true };
    }

    const lines = listDir(dirPath, input.depth, 1, "");
    return { output: lines.join("\n") || "(empty directory)" };
  },
};
