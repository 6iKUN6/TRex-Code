import * as fs from "node:fs";
import * as path from "node:path";
import { z } from "zod/v4";
import { PermissionLevel, type ToolDefinition } from "../types.js";

const inputSchema = z.object({
  path: z.string().describe("Absolute path to the file to read"),
  offset: z.number().int().min(0).optional().describe("Line number to start reading from (0-based)"),
  limit: z.number().int().positive().optional().describe("Maximum number of lines to read"),
});

type Input = z.infer<typeof inputSchema>;

export const readFileTool: ToolDefinition<Input> = {
  name: "read_file",
  description:
    "Read the contents of a file. Returns the file content with line numbers. Supports offset and limit for reading portions of large files.",
  inputSchema,
  permissionLevel: PermissionLevel.LOW,

  describeAction(input) {
    return `Read file: ${input.path}`;
  },

  async execute(input, context) {
    const filePath = path.isAbsolute(input.path) ? input.path : path.resolve(context.cwd, input.path);

    if (!fs.existsSync(filePath)) {
      return { output: `Error: File not found: ${filePath}`, isError: true };
    }

    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      return { output: `Error: Path is a directory: ${filePath}`, isError: true };
    }

    const content = fs.readFileSync(filePath, "utf-8");
    const lines = content.split("\n");

    const offset = input.offset ?? 0;
    const limit = input.limit ?? lines.length;
    const sliced = lines.slice(offset, offset + limit);

    const numbered = sliced
      .map((line, i) => `${String(offset + i + 1).padStart(6)} │ ${line}`)
      .join("\n");

    const total = lines.length;
    const showing =
      offset > 0 || limit < total
        ? `\n(Showing lines ${offset + 1}-${Math.min(offset + limit, total)} of ${total})`
        : "";

    return { output: numbered + showing, metadata: { totalLines: total } };
  },
};
