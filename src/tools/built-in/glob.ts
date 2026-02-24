import * as path from "node:path";
import fg from "fast-glob";
import { z } from "zod/v4";
import { PermissionLevel, type ToolDefinition } from "../types.js";

const inputSchema = z.object({
  pattern: z.string().describe("Glob pattern to match files (e.g. '**/*.ts', 'src/**/*.tsx')"),
  cwd: z.string().optional().describe("Working directory for glob matching"),
  ignore: z.array(z.string()).default(["**/node_modules/**", "**/.git/**"]).describe("Patterns to ignore"),
});

type Input = z.infer<typeof inputSchema>;

export const globTool: ToolDefinition<Input> = {
  name: "glob",
  description: "Find files matching a glob pattern. Returns matching file paths sorted by name. Ignores node_modules and .git by default.",
  inputSchema,
  permissionLevel: PermissionLevel.LOW,

  describeAction(input) {
    return `Glob: ${input.pattern}`;
  },

  async execute(input, context) {
    const cwd = input.cwd
      ? path.isAbsolute(input.cwd)
        ? input.cwd
        : path.resolve(context.cwd, input.cwd)
      : context.cwd;

    const files = await fg(input.pattern, {
      cwd,
      ignore: input.ignore,
      dot: false,
      onlyFiles: true,
      absolute: false,
    });

    files.sort();

    if (files.length === 0) {
      return { output: "No files matched the pattern." };
    }

    const MAX_RESULTS = 200;
    const truncated = files.length > MAX_RESULTS;
    const shown = truncated ? files.slice(0, MAX_RESULTS) : files;

    let output = shown.join("\n");
    if (truncated) {
      output += `\n\n(${files.length} total matches, showing first ${MAX_RESULTS})`;
    } else {
      output += `\n\n(${files.length} matches)`;
    }

    return { output, metadata: { totalMatches: files.length } };
  },
};
