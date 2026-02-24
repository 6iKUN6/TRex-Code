import { createStore } from "zustand/vanilla";
import type { ContentBlock, LLMMessage } from "../llm/types.js";

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: ContentBlock[] | string;
  timestamp: number;
  isStreaming?: boolean;
  streamingText?: string;
}

export interface ToolCallState {
  id: string;
  name: string;
  input?: unknown;
  partialJson?: string;
  result?: string;
  isError?: boolean;
  status: "pending" | "running" | "complete";
}

export interface MessagesState {
  messages: Message[];
  toolCalls: Map<string, ToolCallState>;

  addUserMessage: (content: string) => string;
  addAssistantMessage: () => string;
  appendStreamingText: (id: string, text: string) => void;
  finalizeAssistantMessage: (id: string, content: ContentBlock[]) => void;

  addToolCall: (id: string, name: string) => void;
  updateToolCallInput: (id: string, partialJson: string) => void;
  completeToolCall: (id: string, input: unknown, result: string, isError?: boolean) => void;

  toLLMMessages: () => LLMMessage[];
  clear: () => void;
}

let messageCounter = 0;
function genId(): string {
  return `msg_${Date.now()}_${++messageCounter}`;
}

export const createMessagesStore = () =>
  createStore<MessagesState>((set, get) => ({
    messages: [],
    toolCalls: new Map(),

    addUserMessage(content: string): string {
      const id = genId();
      set((state) => ({
        messages: [
          ...state.messages,
          { id, role: "user", content, timestamp: Date.now() },
        ],
      }));
      return id;
    },

    addAssistantMessage(): string {
      const id = genId();
      set((state) => ({
        messages: [
          ...state.messages,
          {
            id,
            role: "assistant",
            content: [],
            timestamp: Date.now(),
            isStreaming: true,
            streamingText: "",
          },
        ],
      }));
      return id;
    },

    appendStreamingText(id: string, text: string): void {
      set((state) => ({
        messages: state.messages.map((msg) =>
          msg.id === id
            ? { ...msg, streamingText: (msg.streamingText ?? "") + text }
            : msg,
        ),
      }));
    },

    finalizeAssistantMessage(id: string, content: ContentBlock[]): void {
      set((state) => ({
        messages: state.messages.map((msg) =>
          msg.id === id
            ? { ...msg, content, isStreaming: false, streamingText: undefined }
            : msg,
        ),
      }));
    },

    addToolCall(id: string, name: string): void {
      set((state) => {
        const newMap = new Map(state.toolCalls);
        newMap.set(id, { id, name, status: "pending" });
        return { toolCalls: newMap };
      });
    },

    updateToolCallInput(id: string, partialJson: string): void {
      set((state) => {
        const newMap = new Map(state.toolCalls);
        const existing = newMap.get(id);
        if (existing) {
          newMap.set(id, {
            ...existing,
            partialJson: (existing.partialJson ?? "") + partialJson,
            status: "running",
          });
        }
        return { toolCalls: newMap };
      });
    },

    completeToolCall(id: string, input: unknown, result: string, isError?: boolean): void {
      set((state) => {
        const newMap = new Map(state.toolCalls);
        const existing = newMap.get(id);
        if (existing) {
          newMap.set(id, { ...existing, input, result, isError, status: "complete" });
        }
        return { toolCalls: newMap };
      });
    },

    toLLMMessages(): LLMMessage[] {
      return get().messages.map((msg) => ({
        role: msg.role,
        content: msg.isStreaming ? (msg.streamingText ?? "") : msg.content,
      }));
    },

    clear(): void {
      set({ messages: [], toolCalls: new Map() });
    },
  }));
