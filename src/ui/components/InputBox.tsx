import React, { useState, useCallback } from "react";
import { Box, Text, useInput } from "ink";

interface InputBoxProps {
  onSubmit: (text: string) => void;
  isDisabled?: boolean;
  placeholder?: string;
}

export function InputBox({
  onSubmit,
  isDisabled = false,
  placeholder = "Type a message...",
}: InputBoxProps): React.ReactElement {
  const [text, setText] = useState("");
  const [cursorPos, setCursorPos] = useState(0);

  const handleSubmit = useCallback(() => {
    const trimmed = text.trim();
    if (trimmed) {
      onSubmit(trimmed);
      setText("");
      setCursorPos(0);
    }
  }, [text, onSubmit]);

  useInput(
    (input, key) => {
      if (isDisabled) return;

      // Ctrl+Enter or plain Enter to submit (single-line mode for simplicity)
      if (key.return) {
        handleSubmit();
        return;
      }

      if (key.backspace || key.delete) {
        if (cursorPos > 0) {
          setText((prev) => prev.slice(0, cursorPos - 1) + prev.slice(cursorPos));
          setCursorPos((prev) => prev - 1);
        }
        return;
      }

      if (key.leftArrow) {
        setCursorPos((prev) => Math.max(0, prev - 1));
        return;
      }

      if (key.rightArrow) {
        setCursorPos((prev) => Math.min(text.length, prev + 1));
        return;
      }

      // Regular character input
      if (input && !key.ctrl && !key.meta) {
        setText((prev) => prev.slice(0, cursorPos) + input + prev.slice(cursorPos));
        setCursorPos((prev) => prev + input.length);
      }
    },
    { isActive: !isDisabled },
  );

  const displayText = text || placeholder;
  const showPlaceholder = !text;

  return (
    <Box borderStyle="single" borderColor={isDisabled ? "gray" : "cyan"} paddingX={1}>
      <Text color="cyan" bold>
        {"❯ "}
      </Text>
      <Text dimColor={showPlaceholder || isDisabled}>
        {isDisabled ? "Waiting..." : displayText}
      </Text>
      {!isDisabled && !showPlaceholder && (
        <Text backgroundColor="white" color="black">
          {" "}
        </Text>
      )}
    </Box>
  );
}
