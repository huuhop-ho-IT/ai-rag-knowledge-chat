import { countTokens } from 'gpt-tokenizer';

/** Rough completion-length assumption used only to pre-flight budget checks before calling the LLM. */
export const ASSUMED_COMPLETION_TOKENS = 400;

export function estimatePromptTokens(text: string): number {
  return countTokens(text);
}

export function estimateCostUsd(totalTokens: number, pricePer1kTokensUsd: number): number {
  return (totalTokens / 1000) * pricePer1kTokensUsd;
}
