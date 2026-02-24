import React from "react";
import { Box, Text } from "ink";
import { AgentStatus } from "../../agent/types.js";

const DEFAULT_URLS: Record<string, string> = {
  anthropic: "https://api.anthropic.com",
  openai: "https://api.openai.com/v1",
};

interface StatusBarProps {
  model: string;
  provider: string;
  status: AgentStatus;
  totalTokens: { input: number; output: number };
  baseUrl?: string;
}

export function StatusBar({ model, provider, status, totalTokens, baseUrl }: StatusBarProps): React.ReactElement {
  const isCustomUrl = baseUrl && baseUrl !== DEFAULT_URLS[provider];
  const hostLabel = isCustomUrl ? extractHost(baseUrl) : provider;

  return (
    <Box>
      <Text dimColor>
        <Text color="cyan">{hostLabel}</Text>
        <Text>/{model}</Text>
        <Text> | </Text>
        <Text color={getStatusColor(status)}>{formatStatus(status)}</Text>
        <Text> | </Text>
        <Text>tokens: {formatTokens(totalTokens.input + totalTokens.output)}</Text>
        <Text> | </Text>
        <Text>/model to switch | Ctrl+C to cancel</Text>
      </Text>
    </Box>
  );
}

function extractHost(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname;
  } catch {
    return url;
  }
}

function formatStatus(status: AgentStatus): string {
  switch (status) {
    case AgentStatus.IDLE:
      return "Ready";
    case AgentStatus.THINKING:
      return "Thinking...";
    case AgentStatus.STREAMING:
      return "Streaming...";
    case AgentStatus.TOOL_CALLING:
      return "Running tool...";
    case AgentStatus.AWAITING_PERMISSION:
      return "Awaiting permission";
    case AgentStatus.ERROR:
      return "Error";
  }
}

function getStatusColor(status: AgentStatus): string {
  switch (status) {
    case AgentStatus.IDLE:
      return "green";
    case AgentStatus.ERROR:
      return "red";
    case AgentStatus.AWAITING_PERMISSION:
      return "yellow";
    default:
      return "cyan";
  }
}

function formatTokens(count: number): string {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}k`;
  }
  return String(count);
}
