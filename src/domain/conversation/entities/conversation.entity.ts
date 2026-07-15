export type MessageRole = 'user' | 'assistant' | 'system';

export class Message {
  constructor(
    public readonly id: string,
    public readonly conversationId: string,
    public readonly role: MessageRole,
    public readonly content: string,
    public readonly tokensUsed: number,
    public readonly retrievedChunkIds: string[],
    public readonly latencyMs: number | null,
    public readonly createdAt: Date,
  ) {}
}

export class Conversation {
  constructor(
    public readonly id: string,
    public readonly userId: string,
    public readonly channel: string,
    public readonly createdAt: Date,
    public messages: Message[] = [],
  ) {}

  /** Last N messages, oldest first — used to build the RAG prompt window. */
  recentHistory(windowSize: number): Message[] {
    return this.messages.slice(-windowSize);
  }
}
