import { Inject, Injectable, Logger } from '@nestjs/common';
import { IDocumentRepository } from '../../../domain/document/repositories/document.repository.interface';
import { DOCUMENT_REPOSITORY } from '../../ports/repository.tokens';
import { chunkText } from '../../../infrastructure/chunking/text-chunker';
import { EmbeddingQueueService } from '../../../infrastructure/queue/embedding-queue.service';
import { AppConfig } from '../../../config/configuration';
import { ConfigService } from '@nestjs/config';

export interface IngestDocumentInput {
  title: string;
  source?: string;
  content: string;
}

@Injectable()
export class IngestDocumentUseCase {
  private readonly logger = new Logger(IngestDocumentUseCase.name);

  constructor(
    @Inject(DOCUMENT_REPOSITORY) private readonly documentRepository: IDocumentRepository,
    private readonly embeddingQueue: EmbeddingQueueService,
    private readonly configService: ConfigService<AppConfig, true>,
  ) {}

  async execute(input: IngestDocumentInput) {
    const rag = this.configService.get('rag', { infer: true });
    const document = await this.documentRepository.create(input.title, input.source ?? null);

    const chunks = chunkText(input.content, rag.chunkSize, rag.chunkOverlap);
    this.logger.log(`Document ${document.id} split into ${chunks.length} chunk(s), queueing for embedding`);

    // Each chunk is its own retryable BullMQ job — a failure embedding chunk #7
    // doesn't force us to redo chunks #1-6. Failures beyond maxAttempts land
    // in the failed_jobs table (application-level dead-letter queue).
    await Promise.all(
      chunks.map((content, chunkIndex) =>
        this.embeddingQueue.enqueue({ documentId: document.id, chunkIndex, content, totalChunks: chunks.length }),
      ),
    );

    await this.documentRepository.updateStatus(document.id, 'processing');
    return document;
  }
}
