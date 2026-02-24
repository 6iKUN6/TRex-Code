import React, { useMemo } from "react";
import { Text } from "ink";
import { marked } from "marked";
// @ts-expect-error -- no type declarations for marked-terminal
import { markedTerminal } from "marked-terminal";

// Configure marked with terminal renderer
marked.use(markedTerminal() as any);

interface MarkdownRendererProps {
  content: string;
  isStreaming?: boolean;
}

export function MarkdownRenderer({ content, isStreaming }: MarkdownRendererProps): React.ReactElement {
  const rendered = useMemo(() => {
    if (!content) return "";

    if (isStreaming) {
      // During streaming, only parse complete lines to avoid partial markdown artifacts
      const lines = content.split("\n");
      const lastLine = lines[lines.length - 1];
      const isLastLineComplete = content.endsWith("\n") || !lastLine;

      if (isLastLineComplete) {
        return String(marked.parse(content)).trimEnd();
      }

      // Parse all but the last line, append last line raw
      const completeLines = lines.slice(0, -1).join("\n");
      const parsedComplete = completeLines ? String(marked.parse(completeLines)).trimEnd() : "";
      return parsedComplete + (parsedComplete ? "\n" : "") + (lastLine ?? "");
    }

    return String(marked.parse(content)).trimEnd();
  }, [content, isStreaming]);

  return <Text>{rendered}</Text>;
}
