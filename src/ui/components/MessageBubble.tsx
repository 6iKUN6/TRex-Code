import React from "react";
import { Box, Text } from "ink";
import { MarkdownRenderer } from "./MarkdownRenderer.js";
import type { Message } from "../../store/messages.js";
import type { ContentBlock } from "../../llm/types.js";

interface MessageBubbleProps {
  message: Message;
}

export function MessageBubble({ message }: MessageBubbleProps): React.ReactElement {
  const isUser = message.role === "user";

  return (
    <Box flexDirection="column" marginBottom={1}>
      <Text bold color={isUser ? "green" : "blue"}>
        {isUser ? "You" : "Assistant"}
      </Text>
      {renderContent(message)}
    </Box>
  );
}

function renderContent(message: Message): React.ReactNode {
  if (message.isStreaming && message.streamingText) {
    return <MarkdownRenderer content={message.streamingText} isStreaming />;
  }

  if (typeof message.content === "string") {
    return <MarkdownRenderer content={message.content} />;
  }

  const blocks = message.content as ContentBlock[];
  return (
    <>
      {blocks.map((block, i) => {
        if (block.type === "text") {
          return <MarkdownRenderer key={i} content={block.text} />;
        }
        if (block.type === "tool_use") {
          return (
            <Text key={i} dimColor>
              [Tool call: {block.name}]
            </Text>
          );
        }
        return null;
      })}
    </>
  );
}
