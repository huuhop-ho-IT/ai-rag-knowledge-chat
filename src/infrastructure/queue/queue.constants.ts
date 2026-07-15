export const EMBEDDING_QUEUE = 'embedding-queue';

export const EMBEDDING_JOBS = {
  EMBED_CHUNK: 'embed-chunk',
} as const;

export interface EmbedChunkJobData {
  documentId: string;
  chunkIndex: number;
  content: string;
  totalChunks: number;
}
