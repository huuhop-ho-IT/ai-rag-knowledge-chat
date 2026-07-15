import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueueEvents } from 'bullmq';
import { EMBEDDING_QUEUE } from './queue.constants';
import { DOCUMENT_REPOSITORY } from '../../application/ports/repository.tokens';
import { IDocumentRepository } from '../../domain/document/repositories/document.repository.interface';
import { AppConfig } from '../../config/configuration';

/**
 * Application-level Dead Letter Queue: once BullMQ exhausts retry attempts
 * for a job, we persist it to the `failed_jobs` table so it's inspectable
 * via GET /documents/failed-jobs. Conceptually similar to the Kafka DLQ
 * pattern in the (fully separate, no runtime dependency) nestjs-kafka-pipeline
 * project, just adapted for a Redis-backed queue.
 */
@Injectable()
export class FailedJobListener implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FailedJobListener.name);
  private queueEvents!: QueueEvents;

  constructor(
    @Inject(DOCUMENT_REPOSITORY) private readonly documentRepository: IDocumentRepository,
    private readonly configService: ConfigService<AppConfig, true>,
  ) {}

  onModuleInit(): void {
    const redisConfig = this.configService.get('redis', { infer: true });
    this.queueEvents = new QueueEvents(EMBEDDING_QUEUE, {
      connection: { host: redisConfig.host, port: redisConfig.port, password: redisConfig.password },
    });

    this.queueEvents.on('failed', async ({ jobId, failedReason }) => {
      this.logger.error(`Job ${jobId} moved to DLQ after exhausting retries: ${failedReason}`);
      await this.documentRepository.recordFailedJob(EMBEDDING_QUEUE, jobId, { jobId }, failedReason, 3);
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.queueEvents?.close();
  }
}
