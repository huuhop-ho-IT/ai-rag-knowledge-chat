export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmCompletionResult {
  content: string;
  promptTokens: number;
  completionTokens: number;
}

export const LLM_PROVIDER = Symbol('LLM_PROVIDER');

/**
 * Strategy interface so the app can run against a real LLM in production and
 * a deterministic mock in local/dev/CI — no API key, no cost, same code path.
 */
export interface ILlmProvider {
  /**
   * Streams the completion token-by-token via onToken, and resolves with the
   * final aggregated result (content + token usage) once the stream ends.
   */
  streamChatCompletion(messages: ChatMessage[], onToken: (token: string) => void): Promise<LlmCompletionResult>;
}
