import React from "react";
import { Box, Text } from "ink";

interface FileDiffViewProps {
  diff: string;
  filePath?: string;
}

export function FileDiffView({ diff, filePath }: FileDiffViewProps): React.ReactElement {
  const lines = diff.split("\n");

  return (
    <Box flexDirection="column" marginLeft={2}>
      {filePath && (
        <Text bold dimColor>
          {filePath}
        </Text>
      )}
      {lines.map((line, i) => (
        <Text key={i} color={getLineColor(line)}>
          {line}
        </Text>
      ))}
    </Box>
  );
}

function getLineColor(line: string): string | undefined {
  if (line.startsWith("+ ") || line.startsWith("+\t")) return "green";
  if (line.startsWith("- ") || line.startsWith("-\t")) return "red";
  if (line.startsWith("@")) return "cyan";
  return undefined;
}
