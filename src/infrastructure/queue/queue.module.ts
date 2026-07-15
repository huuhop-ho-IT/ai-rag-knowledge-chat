import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { EMBEDDING_QUEUE } from './queue.constants';
import { EmbeddingQueueService } from './embedding-queue.service';
import { EmbeddingProcessor } from './embedding.processor';
import { FailedJobListener } from './failed-job.listener';
import { LlmModule } from '../llm/llm.module';

@Module({
  imports: [BullModule.registerQueue({ name: EMBEDDING_QUEUE }), LlmModule],
  providers: [EmbeddingQueueService, EmbeddingProcessor, FailedJobListener],
  exports: [EmbeddingQueueService],
})
export class QueueModule {}
