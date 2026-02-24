import React, { useState, useEffect } from "react";
import { Box, Text, useInput } from "ink";
import type { ModelInfo } from "../../llm/types.js";
import { Spinner } from "./Spinner.js";

interface ModelSelectorProps {
  models: ModelInfo[] | null;
  isLoading: boolean;
  error: string | null;
  currentModel: string;
  onSelect: (modelId: string) => void;
  onCancel: () => void;
}

export function ModelSelector({
  models,
  isLoading,
  error,
  currentModel,
  onSelect,
  onCancel,
}: ModelSelectorProps): React.ReactElement {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [filter, setFilter] = useState("");

  const filteredModels = models?.filter((m) => {
    if (!filter) return true;
    const lower = filter.toLowerCase();
    return m.id.toLowerCase().includes(lower) || (m.name?.toLowerCase().includes(lower) ?? false);
  }) ?? [];

  // Keep selected index in bounds
  useEffect(() => {
    if (selectedIndex >= filteredModels.length) {
      setSelectedIndex(Math.max(0, filteredModels.length - 1));
    }
  }, [filteredModels.length, selectedIndex]);

  useInput((input, key) => {
    if (key.escape) {
      onCancel();
      return;
    }

    if (key.return && filteredModels.length > 0) {
      const model = filteredModels[selectedIndex];
      if (model) {
        onSelect(model.id);
      }
      return;
    }

    if (key.upArrow) {
      setSelectedIndex((prev) => Math.max(0, prev - 1));
      return;
    }

    if (key.downArrow) {
      setSelectedIndex((prev) => Math.min(filteredModels.length - 1, prev + 1));
      return;
    }

    if (key.backspace || key.delete) {
      setFilter((prev) => prev.slice(0, -1));
      return;
    }

    if (input && !key.ctrl && !key.meta) {
      setFilter((prev) => prev + input);
    }
  });

  if (isLoading) {
    return (
      <Box flexDirection="column" borderStyle="round" borderColor="cyan" paddingX={1}>
        <Text bold color="cyan">Model Selection</Text>
        <Spinner label="Fetching models..." />
      </Box>
    );
  }

  if (error) {
    return (
      <Box flexDirection="column" borderStyle="round" borderColor="red" paddingX={1}>
        <Text bold color="red">Model Selection Error</Text>
        <Text color="red">{error}</Text>
        <Text dimColor>Press Esc to close</Text>
      </Box>
    );
  }

  // Show at most 15 models in the visible list
  const maxVisible = 15;
  const startIdx = Math.max(0, Math.min(selectedIndex - Math.floor(maxVisible / 2), filteredModels.length - maxVisible));
  const visibleModels = filteredModels.slice(startIdx, startIdx + maxVisible);

  return (
    <Box flexDirection="column" borderStyle="round" borderColor="cyan" paddingX={1}>
      <Text bold color="cyan">
        Model Selection ({filteredModels.length} models)
      </Text>
      <Text dimColor>
        Current: <Text color="green">{currentModel}</Text>
      </Text>

      {filter && (
        <Text>
          Filter: <Text color="yellow">{filter}</Text>
        </Text>
      )}

      <Box flexDirection="column" marginTop={1}>
        {visibleModels.map((model, i) => {
          const realIndex = startIdx + i;
          const isSelected = realIndex === selectedIndex;
          const isCurrent = model.id === currentModel;

          return (
            <Box key={model.id}>
              <Text color={isSelected ? "cyan" : undefined} bold={isSelected}>
                {isSelected ? ">" : " "} {model.id}
              </Text>
              {model.name && model.name !== model.id && (
                <Text dimColor> ({model.name})</Text>
              )}
              {model.ownedBy && (
                <Text dimColor> [{model.ownedBy}]</Text>
              )}
              {isCurrent && (
                <Text color="green"> *current</Text>
              )}
            </Box>
          );
        })}
      </Box>

      {filteredModels.length === 0 && (
        <Text dimColor>No models match the filter.</Text>
      )}

      <Box marginTop={1}>
        <Text dimColor>
          Type to filter | Up/Down to navigate | Enter to select | Esc to cancel
        </Text>
      </Box>
    </Box>
  );
}
