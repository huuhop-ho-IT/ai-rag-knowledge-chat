import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Queue } from 'bullmq';
import { EMBEDDING_JOBS, EMBEDDING_QUEUE, EmbedChunkJobData } from './queue.constants';

@Injectable()
export class EmbeddingQueueService {
  constructor(@InjectQueue(EMBEDDING_QUEUE) private readonly queue: Queue<EmbedChunkJobData>) {}

  async enqueue(data: EmbedChunkJobData): Promise<void> {
    await this.queue.add(EMBEDDING_JOBS.EMBED_CHUNK, data, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 500 },
      removeOnComplete: 500,
      removeOnFail: false, // keep failed jobs around until the DLQ listener persists + we inspect them
    });
  }
}
