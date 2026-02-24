import React from "react";
import { Box, Text } from "ink";
import type { ToolCallState } from "../../store/messages.js";
import { Spinner } from "./Spinner.js";

interface ToolCallDisplayProps {
  toolCall: ToolCallState;
}

export function ToolCallDisplay({ toolCall }: ToolCallDisplayProps): React.ReactElement {
  return (
    <Box flexDirection="column" marginLeft={2} marginBottom={1}>
      <Box>
        {toolCall.status !== "complete" ? (
          <Spinner />
        ) : (
          <Text color={toolCall.isError ? "red" : "green"}>
            {toolCall.isError ? "✗" : "✓"}
          </Text>
        )}
        <Text bold> {toolCall.name}</Text>
        {toolCall.status === "running" && <Text dimColor> (running...)</Text>}
      </Box>

      {toolCall.input != null && (
        <Box marginLeft={2}>
          <Text dimColor>
            {String(formatInput(toolCall.input))}
          </Text>
        </Box>
      )}

      {toolCall.result && (
        <Box marginLeft={2} marginTop={0}>
          <Text color={toolCall.isError ? "red" : undefined} wrap="truncate-end">
            {truncate(toolCall.result, 500)}
          </Text>
        </Box>
      )}
    </Box>
  );
}

function formatInput(input: unknown): string {
  if (typeof input === "object" && input !== null) {
    const obj = input as Record<string, unknown>;
    return Object.entries(obj)
      .map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`)
      .join(", ");
  }
  return String(input);
}

function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength) + "...";
}
