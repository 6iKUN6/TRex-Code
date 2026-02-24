import { useCallback, useRef, useEffect } from "react";
import type { StoreApi } from "zustand";
import { AgentLoop } from "../../agent/loop.js";
import { collectContext, buildSystemPrompt, processUserMessage } from "../../agent/context.js";
import type { AgentEvent } from "../../agent/types.js";
import type { LLMProvider } from "../../llm/types.js";
import type { ToolRegistry } from "../../tools/registry.js";
import type { PermissionManager } from "../../permissions/manager.js";
import type { MessagesState } from "../../store/messages.js";
import type { AgentState } from "../../store/agent.js";
import { AgentStatus } from "../../agent/types.js";

interface UseAgentOptions {
  provider: LLMProvider;
  registry: ToolRegistry;
  permissionManager: PermissionManager;
  messagesStore: StoreApi<MessagesState>;
  agentStore: StoreApi<AgentState>;
}

export function useAgent({ provider, registry, permissionManager, messagesStore, agentStore }: UseAgentOptions) {
  const loopRef = useRef<AgentLoop | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const loop = new AgentLoop(provider, registry, permissionManager);

    loop.onEvent((event: AgentEvent) => {
      const ms = messagesStore.getState();
      const as_ = agentStore.getState();

      switch (event.type) {
        case "status_change":
          as_.setStatus(event.status);
          break;

        case "text_delta": {
          const msgs = ms.messages;
          const lastMsg = msgs[msgs.length - 1];
          if (lastMsg && lastMsg.role === "assistant" && lastMsg.isStreaming) {
            ms.appendStreamingText(lastMsg.id, event.text);
          }
          break;
        }

        case "text_complete":
          break;

        case "tool_call_start":
          ms.addToolCall(event.id, event.name);
          break;

        case "tool_call_input":
          ms.updateToolCallInput(event.id, event.partialJson);
          break;

        case "tool_call_complete":
          ms.completeToolCall(event.id, event.input, event.result, event.isError);
          break;

        case "turn_complete":
          if (event.usage) {
            as_.addTokenUsage(event.usage.inputTokens, event.usage.outputTokens);
          }
          break;

        case "error":
          as_.setError(event.error);
          break;
      }
    });

    loopRef.current = loop;

    return () => {
      abortRef.current?.abort();
    };
  }, [provider, registry, permissionManager, messagesStore, agentStore]);

  const sendMessage = useCallback(
    async (userInput: string) => {
      const loop = loopRef.current;
      if (!loop) return;

      const ms = messagesStore.getState();
      const as_ = agentStore.getState();

      if (userInput.toLowerCase() === "/exit") {
        process.exit(0);
      }

      if (userInput.toLowerCase() === "/clear") {
        ms.clear();
        loop.setMessages([]);
        return;
      }

      const processedInput = processUserMessage(userInput, process.cwd());

      ms.addUserMessage(userInput);
      ms.addAssistantMessage();

      const ctx = collectContext(process.cwd());
      const systemPrompt = buildSystemPrompt(ctx);

      as_.reset();

      abortRef.current = new AbortController();

      try {
        await loop.run(processedInput, {
          systemPrompt,
          abortSignal: abortRef.current.signal,
        });
      } catch (err) {
        if (err instanceof Error && err.message.includes("aborted")) {
          as_.setStatus(AgentStatus.IDLE);
        } else {
          as_.setError(err instanceof Error ? err : new Error(String(err)));
          as_.setStatus(AgentStatus.ERROR);
        }
      }
    },
    [messagesStore, agentStore],
  );

  const abort = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  return { sendMessage, abort };
}
