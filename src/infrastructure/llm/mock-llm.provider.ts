import { Injectable } from '@nestjs/common';
import { ChatMessage, ILlmProvider, LlmCompletionResult } from '../../application/ports/llm-provider.port';
import { countTokens } from 'gpt-tokenizer';

/**
 * Zero-cost LLM stand-in for demos without an OpenAI key.
 * Produces different answers from the question type + retrieved context —
 * enough to exercise streaming / RAG UX without sounding like the same sentence every time.
 */
@Injectable()
export class MockLlmProvider implements ILlmProvider {
  async streamChatCompletion(
    messages: ChatMessage[],
    onToken: (token: string) => void,
  ): Promise<LlmCompletionResult> {
    const userMessage = ([...messages].reverse().find((m) => m.role === 'user')?.content ?? '').trim();
    const systemMessage = messages.find((m) => m.role === 'system')?.content ?? '';
    const context = extractContext(systemMessage);
    const answer = buildAnswer(userMessage, context);

    for (const word of answer.split(/(\s+)/)) {
      if (!word) continue;
      onToken(word);
      await sleep(6);
    }

    const promptText = messages.map((m) => m.content).join('\n');
    return {
      content: answer,
      promptTokens: countTokens(promptText),
      completionTokens: countTokens(answer),
    };
  }
}

function buildAnswer(question: string, context: string | null): string {
  const q = question.toLowerCase();

  if (isGreeting(q)) {
    return (
      'Hi! I am the support assistant for this demo. ' +
      'Ask me about topics covered in the knowledge base — for example refunds, shipping, or anything you ingested — and I will answer from those documents.'
    );
  }

  if (!context || isPlaceholderContext(context)) {
    return (
      `I do not have enough knowledge-base context for "${question}". ` +
      'Ingest a related document in the sidebar, wait until status is ready, then ask again.'
    );
  }

  if (!isRelevant(question, context)) {
    return (
      `I searched the knowledge base for "${question}", but the closest documents do not seem to match well. ` +
      'Try a more specific question, or ingest a document that covers this topic.'
    );
  }

  if (/how long|bao lâu|mất bao|within|days|ngày/.test(q)) {
    const sentence =
      pickSentence(context, [/day/i, /ngày/i, /within/i, /business/i]) ?? firstSentence(context);
    return `Regarding timing: ${sentence}`;
  }

  if (/contact|email|liên hệ|support@|phone|gọi/.test(q)) {
    const sentence =
      pickSentence(context, [/contact/i, /email/i, /support@/i, /liên hệ/i]) ?? firstSentence(context);
    return `Here is how to get in touch, based on the docs: ${sentence}`;
  }

  if (/eligible|không được|not eligible|digital|đã tải/.test(q)) {
    const sentence =
      pickSentence(context, [/eligible/i, /digital/i, /downloaded/i, /defective/i]) ??
      firstSentence(context);
    return `About eligibility: ${sentence}`;
  }

  if (/refund|hoàn tiền|return|policy|chính sách/.test(q)) {
    return `From the knowledge base: ${summarize(context, 280)}`;
  }

  return `Based on the closest document I found: ${summarize(context, 260)}`;
}

function isGreeting(q: string): boolean {
  return /^(hi|hello|hey|xin chào|chào|alo|yo)[\s!?.]*$/i.test(q) || q.length <= 2;
}

function isPlaceholderContext(context: string): boolean {
  return /no relevant documents found/i.test(context);
}

function extractContext(systemMessage: string): string | null {
  const match = systemMessage.match(/Context:\s*([\s\S]*)$/i);
  if (!match) return null;
  const text = match[1].trim();
  return text.length ? text : null;
}

function isRelevant(question: string, context: string): boolean {
  const qWords = tokenize(question).filter((w) => w.length >= 4);
  if (qWords.length === 0) return false;
  const ctx = context.toLowerCase();
  const hits = qWords.filter((w) => ctx.includes(w)).length;
  return hits >= 1 || /refund|policy|shipping|order|payment|hoàn|tiền/i.test(question);
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u024f\s]/gi, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function pickSentence(context: string, patterns: RegExp[]): string | null {
  const sentences = context
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15);
  for (const pattern of patterns) {
    const hit = sentences.find((s) => pattern.test(s));
    if (hit) return hit.replace(/\s+/g, ' ');
  }
  return null;
}

function firstSentence(context: string): string {
  return summarize(context, 200);
}

function summarize(context: string, maxLen: number): string {
  const cleaned = context.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  return cleaned.slice(0, maxLen).replace(/\s+\S*$/, '') + '…';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
