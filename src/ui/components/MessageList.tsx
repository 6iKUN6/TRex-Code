import React from "react";
import { Box } from "ink";
import { MessageBubble } from "./MessageBubble.js";
import type { Message } from "../../store/messages.js";

interface MessageListProps {
  messages: Message[];
}

export function MessageList({ messages }: MessageListProps): React.ReactElement {
  return (
    <Box flexDirection="column" flexGrow={1}>
      {messages.map((msg) => (
        <MessageBubble key={msg.id} message={msg} />
      ))}
    </Box>
  );
}
