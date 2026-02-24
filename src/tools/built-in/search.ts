import * as path from "node:path";
import { execFile } from "node:child_process";
import { z } from "zod/v4";
import { PermissionLevel, type ToolDefinition } from "../types.js";

const inputSchema = z.object({
  pattern: z.string().describe("Search pattern (regex supported)"),
  path: z.string().optional().describe("File or directory to search in"),
  include: z.string().optional().describe("File glob pattern to include (e.g. '*.ts')"),
  caseSensitive: z.boolean().default(true).describe("Whether search is case sensitive"),
  maxResults: z.number().int().positive().default(50).describe("Maximum number of results"),
});

type Input = z.infer<typeof inputSchema>;

function runRipgrep(args: string[], cwd: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile("rg", args, { cwd, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
      if (err && err.code === 1) {
        resolve("");
      } else if (err) {
        reject(new Error(stderr || err.message));
      } else {
        resolve(stdout);
      }
    });
  });
}

function runGrep(args: string[], cwd: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile("grep", args, { cwd, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
      if (err && err.code === 1) {
        resolve("");
      } else if (err) {
        reject(new Error(stderr || err.message));
      } else {
        resolve(stdout);
      }
    });
  });
}

export const searchTool: ToolDefinition<Input> = {
  name: "search",
  description: "Search for patterns in files using ripgrep (falls back to grep). Returns matching lines with file paths and line numbers.",
  inputSchema,
  permissionLevel: PermissionLevel.LOW,

  describeAction(input) {
    return `Search: "${input.pattern}"${input.path ? ` in ${input.path}` : ""}`;
  },

  async execute(input, context) {
    const searchPath = input.path
      ? path.isAbsolute(input.path)
        ? input.path
        : path.resolve(context.cwd, input.path)
      : context.cwd;

    try {
      const args = [
        "--line-number",
        "--no-heading",
        "--color=never",
        `--max-count=${input.maxResults}`,
      ];

      if (!input.caseSensitive) args.push("--ignore-case");
      if (input.include) args.push("--glob", input.include);

      args.push(input.pattern, searchPath);

      const result = await runRipgrep(args, context.cwd);

      if (!result.trim()) {
        return { output: "No matches found." };
      }

      const lines = result.trim().split("\n");
      return {
        output: lines.join("\n") + `\n\n(${lines.length} matches)`,
        metadata: { matchCount: lines.length },
      };
    } catch {
      try {
        const args = ["-rn", "--color=never"];
        if (!input.caseSensitive) args.push("-i");
        if (input.include) args.push(`--include=${input.include}`);
        args.push(input.pattern, searchPath);

        const result = await runGrep(args, context.cwd);

        if (!result.trim()) {
          return { output: "No matches found." };
        }

        const lines = result.trim().split("\n").slice(0, input.maxResults);
        return {
          output: lines.join("\n") + `\n\n(${lines.length} matches)`,
          metadata: { matchCount: lines.length },
        };
      } catch (grepErr) {
        return {
          output: `Error: Search failed. Neither ripgrep nor grep available: ${grepErr instanceof Error ? grepErr.message : String(grepErr)}`,
          isError: true,
        };
      }
    }
  },
};
