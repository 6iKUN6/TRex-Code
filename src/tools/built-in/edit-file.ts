import * as fs from "node:fs";
import * as path from "node:path";
import { z } from "zod/v4";
import { PermissionLevel, type ToolDefinition } from "../types.js";
import { generateDiff } from "../../utils/diff.js";

const inputSchema = z.object({
  path: z.string().describe("Absolute path to the file to edit"),
  old_string: z.string().describe("The exact string to find and replace"),
  new_string: z.string().describe("The string to replace with"),
});

type Input = z.infer<typeof inputSchema>;

export const editFileTool: ToolDefinition<Input> = {
  name: "edit_file",
  description:
    "Edit a file by replacing an exact string match. The old_string must appear exactly once in the file. Returns a diff showing the changes.",
  inputSchema,
  permissionLevel: PermissionLevel.HIGH,

  describeAction(input) {
    return `Edit file: ${input.path}`;
  },

  async execute(input, context) {
    const filePath = path.isAbsolute(input.path) ? input.path : path.resolve(context.cwd, input.path);

    if (!fs.existsSync(filePath)) {
      return { output: `Error: File not found: ${filePath}`, isError: true };
    }

    const oldContent = fs.readFileSync(filePath, "utf-8");

    const occurrences = oldContent.split(input.old_string).length - 1;

    if (occurrences === 0) {
      return {
        output: `Error: The old_string was not found in ${filePath}. Make sure it matches exactly, including whitespace and indentation.`,
        isError: true,
      };
    }

    if (occurrences > 1) {
      return {
        output: `Error: The old_string was found ${occurrences} times in ${filePath}. It must appear exactly once. Provide more surrounding context to make the match unique.`,
        isError: true,
      };
    }

    const newContent = oldContent.replace(input.old_string, input.new_string);
    const diff = generateDiff(filePath, oldContent, newContent);

    fs.writeFileSync(filePath, newContent);

    return {
      output: `Edited: ${filePath}\n\n${diff}`,
      metadata: { linesChanged: diff.split("\n").length },
    };
  },
};
