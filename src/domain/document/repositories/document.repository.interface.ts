import { DocumentChunk, KnowledgeDocument } from '../entities/document.entity';

export interface SimilarChunkResult {
  chunk: DocumentChunk;
  distance: number;
}

export interface IDocumentRepository {
  create(title: string, source: string | null): Promise<KnowledgeDocument>;
  updateStatus(id: string, status: KnowledgeDocument['status'], chunkCount?: number): Promise<void>;
  findById(id: string): Promise<KnowledgeDocument | null>;
  findAll(): Promise<KnowledgeDocument[]>;
  findFailedJobs(): Promise<
    { id: string; queueName: string; jobId: string; payload: unknown; error: string; attempts: number; createdAt: Date }[]
  >;
  recordFailedJob(queueName: string, jobId: string, payload: unknown, error: string, attempts: number): Promise<void>;
}

export interface IDocumentChunkRepository {
  insertMany(chunks: Omit<DocumentChunk, 'id'>[]): Promise<void>;
  findSimilar(embedding: number[], topK: number): Promise<SimilarChunkResult[]>;
}
