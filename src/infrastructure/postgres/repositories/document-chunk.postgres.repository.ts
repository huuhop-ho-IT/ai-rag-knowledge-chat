import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../postgres.constants';
import {
  IDocumentChunkRepository,
  SimilarChunkResult,
} from '../../../domain/document/repositories/document.repository.interface';
import { DocumentChunk } from '../../../domain/document/entities/document.entity';

function toVectorLiteral(embedding: number[]): string {
  return `[${embedding.join(',')}]`;
}

@Injectable()
export class DocumentChunkPostgresRepository implements IDocumentChunkRepository {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async insertMany(chunks: Omit<DocumentChunk, 'id'>[]): Promise<void> {
    if (chunks.length === 0) return;

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      for (const chunk of chunks) {
        await client.query(
          `INSERT INTO document_chunks (document_id, chunk_index, content, embedding)
           VALUES ($1, $2, $3, $4)`,
          [chunk.documentId, chunk.chunkIndex, chunk.content, chunk.embedding ? toVectorLiteral(chunk.embedding) : null],
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Cosine-distance nearest-neighbour search via pgvector's `<=>` operator.
   * Lower distance = more similar (0 = identical direction).
   */
  async findSimilar(embedding: number[], topK: number): Promise<SimilarChunkResult[]> {
    const result = await this.pool.query(
      `SELECT id, document_id, chunk_index, content, embedding <=> $1 AS distance
       FROM document_chunks
       WHERE embedding IS NOT NULL
       ORDER BY embedding <=> $1
       LIMIT $2`,
      [toVectorLiteral(embedding), topK],
    );

    return result.rows.map((row) => ({
      chunk: new DocumentChunk(row.id, row.document_id, row.chunk_index, row.content, null),
      distance: parseFloat(row.distance),
    }));
  }
}
