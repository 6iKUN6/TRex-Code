import { createPatch } from "diff";

export function generateDiff(filePath: string, oldContent: string, newContent: string): string {
  const patch = createPatch(filePath, oldContent, newContent, "original", "modified");

  const lines = patch.split("\n");
  // Skip the first 4 header lines of unified diff
  const diffLines = lines.slice(4);

  return diffLines
    .map((line) => {
      if (line.startsWith("+")) return `+ ${line.slice(1)}`;
      if (line.startsWith("-")) return `- ${line.slice(1)}`;
      if (line.startsWith("@")) return line;
      return `  ${line}`;
    })
    .join("\n");
}
