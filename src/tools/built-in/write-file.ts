import * as fs from "node:fs";
import * as path from "node:path";
import { z } from "zod/v4";
import { PermissionLevel, type ToolDefinition } from "../types.js";
import { generateDiff } from "../../utils/diff.js";

const inputSchema = z.object({
  path: z.string().describe("Absolute path to the file to write"),
  content: z.string().describe("Content to write to the file"),
  createDirectories: z.boolean().default(true).describe("Create parent directories if they don't exist"),
});

type Input = z.infer<typeof inputSchema>;

export const writeFileTool: ToolDefinition<Input> = {
  name: "write_file",
  description:
    "Write content to a file. Creates the file if it doesn't exist. Shows a diff if the file already exists.",
  inputSchema,
  permissionLevel: PermissionLevel.HIGH,

  describeAction(input) {
    return `Write file: ${input.path}`;
  },

  async execute(input, context) {
    const filePath = path.isAbsolute(input.path) ? input.path : path.resolve(context.cwd, input.path);
    const dir = path.dirname(filePath);

    if (input.createDirectories && !fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    let diff = "";
    const existed = fs.existsSync(filePath);

    if (existed) {
      const oldContent = fs.readFileSync(filePath, "utf-8");
      diff = generateDiff(filePath, oldContent, input.content);
    }

    fs.writeFileSync(filePath, input.content);

    const lines = input.content.split("\n").length;
    const action = existed ? "Updated" : "Created";
    let output = `${action}: ${filePath} (${lines} lines)`;

    if (diff) {
      output += `\n\n${diff}`;
    }

    return { output, metadata: { action: action.toLowerCase(), lines } };
  },
};
