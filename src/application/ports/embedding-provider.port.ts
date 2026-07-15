export const EMBEDDING_PROVIDER = Symbol('EMBEDDING_PROVIDER');

export interface IEmbeddingProvider {
  readonly dimensions: number;
  embed(text: string): Promise<number[]>;
  embedBatch(texts: string[]): Promise<number[][]>;
}
