import { encodingForModel, type TiktokenModel } from "js-tiktoken";

let encoder: ReturnType<typeof encodingForModel> | null = null;

function getEncoder(): ReturnType<typeof encodingForModel> {
  if (!encoder) {
    try {
      encoder = encodingForModel("gpt-4o" as TiktokenModel);
    } catch {
      // Fallback to cl100k_base
      encoder = encodingForModel("gpt-4" as TiktokenModel);
    }
  }
  return encoder;
}

export function countTokens(text: string): number {
  try {
    const enc = getEncoder();
    return enc.encode(text).length;
  } catch {
    // Fallback: rough approximation
    return Math.ceil(text.length / 4);
  }
}

export function countMessageTokens(messages: Array<{ role: string; content: string | unknown }>): number {
  let total = 0;
  for (const msg of messages) {
    total += 4; // message overhead
    if (typeof msg.content === "string") {
      total += countTokens(msg.content);
    } else {
      total += countTokens(JSON.stringify(msg.content));
    }
  }
  return total;
}
