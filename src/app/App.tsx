import React, { useMemo, useEffect, useState, useCallback } from "react";
import { Box, Text, useApp, useInput } from "ink";
import { useStore } from "zustand/react";

import { createMessagesStore } from "../store/messages.js";
import { createAgentStore } from "../store/agent.js";
import { createConfigStore } from "../store/config.js";

import { createProvider } from "../llm/provider-factory.js";
import type { ModelInfo, LLMProvider } from "../llm/types.js";
import { ToolRegistry } from "../tools/registry.js";
import { PermissionManager } from "../permissions/manager.js";

import { readFileTool } from "../tools/built-in/read-file.js";
import { lsTool } from "../tools/built-in/ls.js";
import { globTool } from "../tools/built-in/glob.js";
import { searchTool } from "../tools/built-in/search.js";
import { writeFileTool } from "../tools/built-in/write-file.js";
import { editFileTool } from "../tools/built-in/edit-file.js";
import { bashTool } from "../tools/built-in/bash.js";

import { ErrorBoundary } from "../ui/components/ErrorBoundary.js";
import { MessageList } from "../ui/components/MessageList.js";
import { InputBox } from "../ui/components/InputBox.js";
import { StatusBar } from "../ui/components/StatusBar.js";
import { PermissionPrompt } from "../ui/components/PermissionPrompt.js";
import { ToolCallDisplay } from "../ui/components/ToolCallDisplay.js";
import { ModelSelector } from "../ui/components/ModelSelector.js";
import { Spinner } from "../ui/components/Spinner.js";
import { SplashScreen } from "../ui/components/SplashScreen.js";

import { useAgent } from "./hooks/useAgent.js";
import { usePermission } from "./hooks/usePermission.js";

import { AgentStatus } from "../agent/types.js";
import type { AppConfig } from "../config/schema.js";
import type { ToolDefinition } from "../tools/types.js";

interface AppProps {
  config: AppConfig;
}

export function App({ config }: AppProps): React.ReactElement {
  const { exit } = useApp();
  const [showSplash, setShowSplash] = useState(process.stdout.isTTY !== false);

  // Create stores
  const messagesStore = useMemo(() => createMessagesStore(), []);
  const agentStore = useMemo(() => createAgentStore(), []);
  const configStore = useMemo(() => createConfigStore(config), [config]);

  // Subscribe to store state
  const messages = useStore(messagesStore, (s) => s.messages);
  const toolCalls = useStore(messagesStore, (s) => s.toolCalls);
  const agentStatus = useStore(agentStore, (s) => s.status);
  const pendingPermission = useStore(agentStore, (s) => s.pendingPermission);
  const totalTokens = useStore(agentStore, (s) => s.totalTokens);
  const error = useStore(agentStore, (s) => s.error);
  const currentConfig = useStore(configStore, (s) => s.config);

  // Create LLM provider and tool registry
  const provider = useMemo(() => createProvider(currentConfig), [currentConfig]);

  const registry = useMemo(() => {
    const reg = new ToolRegistry();
    const tools: ToolDefinition[] = [
      readFileTool,
      lsTool,
      globTool,
      searchTool,
      writeFileTool,
      editFileTool,
      bashTool,
    ];
    for (const tool of tools) {
      reg.register(tool);
    }
    return reg;
  }, []);

  const permissionManager = useMemo(
    () => new PermissionManager(currentConfig.permissions.autoApprove, currentConfig.permissions.alwaysDeny),
    [currentConfig.permissions],
  );

  // Permission flow
  const { createPrompter, respond } = usePermission({ agentStore });

  useEffect(() => {
    permissionManager.setPrompter(createPrompter());
  }, [permissionManager, createPrompter]);

  // Agent
  const { sendMessage, abort } = useAgent({
    provider,
    registry,
    permissionManager,
    messagesStore,
    agentStore,
  });

  // Model selector state
  const [showModelSelector, setShowModelSelector] = useState(false);
  const [modelList, setModelList] = useState<ModelInfo[] | null>(null);
  const [modelListLoading, setModelListLoading] = useState(false);
  const [modelListError, setModelListError] = useState<string | null>(null);

  const openModelSelector = useCallback(async (p: LLMProvider) => {
    setShowModelSelector(true);
    setModelListLoading(true);
    setModelListError(null);
    setModelList(null);

    try {
      const models = await p.listModels();
      setModelList(models);
    } catch (err) {
      setModelListError(err instanceof Error ? err.message : String(err));
    } finally {
      setModelListLoading(false);
    }
  }, []);

  const handleModelSelect = useCallback(
    (modelId: string) => {
      setShowModelSelector(false);
      const providerName = currentConfig.provider;

      if (providerName === "anthropic") {
        configStore.getState().updateConfig({
          anthropic: { ...currentConfig.anthropic, model: modelId },
        });
      } else {
        configStore.getState().updateConfig({
          openai: { ...currentConfig.openai, model: modelId },
        });
      }
    },
    [currentConfig, configStore],
  );

  const handleModelCancel = useCallback(() => {
    setShowModelSelector(false);
  }, []);

  // Handle /model command in sendMessage wrapper
  const handleSubmit = useCallback(
    async (userInput: string) => {
      const trimmed = userInput.trim().toLowerCase();

      if (trimmed === "/model") {
        openModelSelector(provider);
        return;
      }

      await sendMessage(userInput);
    },
    [sendMessage, openModelSelector, provider],
  );

  // Handle Ctrl+C
  useInput((input, key) => {
    if (key.ctrl && input === "c") {
      if (showSplash) {
        setShowSplash(false);
      } else if (showModelSelector) {
        setShowModelSelector(false);
      } else if (agentStatus !== AgentStatus.IDLE) {
        abort();
      } else {
        exit();
      }
    }
  });

  const isProcessing = agentStatus !== AgentStatus.IDLE && agentStatus !== AgentStatus.ERROR;

  // Active tool calls
  const activeToolCalls = useMemo(
    () => Array.from(toolCalls.values()).filter((tc) => tc.status !== "complete" || Date.now() - 0 < 5000),
    [toolCalls],
  );

  const currentModel = currentConfig.provider === "anthropic"
    ? currentConfig.anthropic.model
    : currentConfig.openai.model;

  const currentBaseUrl = currentConfig.provider === "anthropic"
    ? currentConfig.anthropic.baseUrl
    : currentConfig.openai.baseUrl;

  if (showSplash) {
    return (
      <ErrorBoundary>
        <SplashScreen onDone={() => setShowSplash(false)} />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <Box flexDirection="column" minHeight={10}>
        {/* Welcome branding when no messages */}
        {messages.length === 0 && (
          <Box flexDirection="column" paddingLeft={2} paddingTop={1} paddingBottom={1}>
            <Text color="cyan" bold>{" _____ ____           "}</Text>
            <Text color="cyan" bold>{"|_   _|  _ \\ _____  __"}</Text>
            <Text color="cyan" bold>{"  | | | |_) / _ \\ \\/ /"}</Text>
            <Text color="cyan" bold>{"  | | |  _ <  __/>  < "}</Text>
            <Text color="cyan" bold>{"  |_| |_| \\_\\___/_/\\_\\"}</Text>
            <Text dimColor> v0.1.0</Text>
            <Text dimColor>{" "}</Text>
            <Text color="green">{"  Welcome! Type a message to get started."}</Text>
          </Box>
        )}

        {/* Messages */}
        <MessageList messages={messages} />

        {/* Active tool calls */}
        {activeToolCalls.map((tc) => (
          <ToolCallDisplay key={tc.id} toolCall={tc} />
        ))}

        {/* Streaming indicator */}
        {agentStatus === AgentStatus.STREAMING && (
          <Spinner label="Thinking..." />
        )}

        {/* Error display */}
        {error && (
          <Box marginBottom={1}>
            <Text color="red">{error.message}</Text>
          </Box>
        )}

        {/* Permission prompt */}
        {pendingPermission && (
          <PermissionPrompt
            request={pendingPermission.request}
            onDecision={respond}
          />
        )}

        {/* Model selector overlay */}
        {showModelSelector && (
          <ModelSelector
            models={modelList}
            isLoading={modelListLoading}
            error={modelListError}
            currentModel={currentModel}
            onSelect={handleModelSelect}
            onCancel={handleModelCancel}
          />
        )}

        {/* Input */}
        <InputBox
          onSubmit={handleSubmit}
          isDisabled={isProcessing || showModelSelector}
          placeholder="Type a message... (/model, /exit, /clear)"
        />

        {/* Status bar */}
        <StatusBar
          model={currentModel}
          provider={currentConfig.provider}
          status={agentStatus}
          totalTokens={totalTokens}
          baseUrl={currentBaseUrl}
        />
      </Box>
    </ErrorBoundary>
  );
}
