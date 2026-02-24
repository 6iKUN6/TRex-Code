import React from "react";
import { Box, Text, useInput } from "ink";
import type { PermissionRequest } from "../../permissions/types.js";
import { PermissionDecision } from "../../permissions/types.js";

interface PermissionPromptProps {
  request: PermissionRequest;
  onDecision: (decision: PermissionDecision) => void;
}

export function PermissionPrompt({ request, onDecision }: PermissionPromptProps): React.ReactElement {
  useInput((input, key) => {
    if (input === "y" || input === "Y") {
      onDecision(PermissionDecision.ALLOW);
    } else if (input === "n" || input === "N") {
      onDecision(PermissionDecision.DENY);
    } else if (input === "a" || input === "A") {
      onDecision(PermissionDecision.ALLOW_ALWAYS);
    } else if (key.escape) {
      onDecision(PermissionDecision.DENY);
    }
  });

  return (
    <Box flexDirection="column" borderStyle="round" borderColor="yellow" paddingX={1}>
      <Text bold color="yellow">
        Permission Required
      </Text>
      <Text>
        <Text bold>{request.toolName}</Text>: {request.description}
      </Text>
      {request.input != null && (
        <Text dimColor>
          {String(JSON.stringify(request.input, null, 2)).slice(0, 200)}
        </Text>
      )}
      <Box marginTop={1}>
        <Text>
          <Text color="green" bold>[Y]</Text>es{" "}
          <Text color="red" bold>[N]</Text>o{" "}
          <Text color="blue" bold>[A]</Text>lways allow
        </Text>
      </Box>
    </Box>
  );
}
