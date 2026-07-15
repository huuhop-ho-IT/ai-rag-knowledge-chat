import { Inject, Injectable } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../postgres.constants';
import { IDocumentRepository } from '../../../domain/document/repositories/document.repository.interface';
import { KnowledgeDocument } from '../../../domain/document/entities/document.entity';

@Injectable()
export class DocumentPostgresRepository implements IDocumentRepository {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async create(title: string, source: string | null): Promise<KnowledgeDocument> {
    const result = await this.pool.query(
      `INSERT INTO documents (title, source) VALUES ($1, $2)
       RETURNING id, title, source, status, chunk_count, created_at`,
      [title, source],
    );
    return this.toEntity(result.rows[0]);
  }

  async updateStatus(id: string, status: KnowledgeDocument['status'], chunkCount?: number): Promise<void> {
    if (chunkCount === undefined) {
      await this.pool.query(`UPDATE documents SET status = $2, updated_at = now() WHERE id = $1`, [id, status]);
      return;
    }
    await this.pool.query(
      `UPDATE documents SET status = $2, chunk_count = $3, updated_at = now() WHERE id = $1`,
      [id, status, chunkCount],
    );
  }

  async findById(id: string): Promise<KnowledgeDocument | null> {
    const result = await this.pool.query(
      `SELECT id, title, source, status, chunk_count, created_at FROM documents WHERE id = $1`,
      [id],
    );
    return result.rows[0] ? this.toEntity(result.rows[0]) : null;
  }

  async findAll(): Promise<KnowledgeDocument[]> {
    const result = await this.pool.query(
      `SELECT id, title, source, status, chunk_count, created_at
       FROM documents
       ORDER BY created_at DESC`,
    );
    return result.rows.map((row) => this.toEntity(row));
  }

  async findFailedJobs() {
    const result = await this.pool.query(
      `SELECT id, queue_name, job_id, payload, error, attempts, created_at
       FROM failed_jobs ORDER BY created_at DESC LIMIT 100`,
    );
    return result.rows.map((row) => ({
      id: row.id,
      queueName: row.queue_name,
      jobId: row.job_id,
      payload: row.payload,
      error: row.error,
      attempts: row.attempts,
      createdAt: row.created_at,
    }));
  }

  async recordFailedJob(queueName: string, jobId: string, payload: unknown, error: string, attempts: number): Promise<void> {
    await this.pool.query(
      `INSERT INTO failed_jobs (queue_name, job_id, payload, error, attempts) VALUES ($1, $2, $3, $4, $5)`,
      [queueName, jobId, JSON.stringify(payload), error, attempts],
    );
  }

  private toEntity(row: any): KnowledgeDocument {
    return new KnowledgeDocument(row.id, row.title, row.source, row.status, row.chunk_count, row.created_at);
  }
}
