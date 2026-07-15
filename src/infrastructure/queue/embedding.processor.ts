import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { EMBEDDING_QUEUE, EmbedChunkJobData } from './queue.constants';
import { EMBEDDING_PROVIDER, IEmbeddingProvider } from '../../application/ports/embedding-provider.port';
import { DOCUMENT_CHUNK_REPOSITORY, DOCUMENT_REPOSITORY } from '../../application/ports/repository.tokens';
import {
  IDocumentChunkRepository,
  IDocumentRepository,
} from '../../domain/document/repositories/document.repository.interface';

/**
 * Consumes embedding jobs produced by IngestDocumentUseCase. Each chunk is
 * embedded and written to pgvector independently, so a transient failure on
 * one chunk (rate limit, network blip) doesn't require re-processing the
 * whole document — BullMQ retries just that job with exponential backoff.
 */
@Processor(EMBEDDING_QUEUE)
export class EmbeddingProcessor extends WorkerHost {
  private readonly logger = new Logger(EmbeddingProcessor.name);

  constructor(
    @Inject(EMBEDDING_PROVIDER) private readonly embeddingProvider: IEmbeddingProvider,
    @Inject(DOCUMENT_CHUNK_REPOSITORY) private readonly chunkRepository: IDocumentChunkRepository,
    @Inject(DOCUMENT_REPOSITORY) private readonly documentRepository: IDocumentRepository,
  ) {
    super();
  }

  async process(job: Job<EmbedChunkJobData>): Promise<void> {
    const { documentId, chunkIndex, content, totalChunks } = job.data;
    this.logger.log(`Embedding document=${documentId} chunk=${chunkIndex + 1}/${totalChunks}`);

    const embedding = await this.embeddingProvider.embed(content);
    await this.chunkRepository.insertMany([{ documentId, chunkIndex, content, embedding }]);

    // Best-effort: mark the document ready once every chunk has landed.
    // Fine for a demo project; a production system would track per-document
    // progress in Redis/Postgres to avoid the race between concurrent workers.
    const document = await this.documentRepository.findById(documentId);
    if (document && chunkIndex === totalChunks - 1) {
      await this.documentRepository.updateStatus(documentId, 'ready', totalChunks);
    }
  }
}
