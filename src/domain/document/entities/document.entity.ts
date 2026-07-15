export type DocumentStatus = 'pending' | 'processing' | 'ready' | 'failed';

export class DocumentChunk {
  constructor(
    public readonly id: string,
    public readonly documentId: string,
    public readonly chunkIndex: number,
    public readonly content: string,
    public readonly embedding: number[] | null,
  ) {}
}

export class KnowledgeDocument {
  constructor(
    public readonly id: string,
    public readonly title: string,
    public readonly source: string | null,
    public status: DocumentStatus,
    public chunkCount: number,
    public readonly createdAt: Date,
  ) {}

  markProcessing(): void {
    this.status = 'processing';
  }

  markReady(chunkCount: number): void {
    this.status = 'ready';
    this.chunkCount = chunkCount;
  }

  markFailed(): void {
    this.status = 'failed';
  }
}
