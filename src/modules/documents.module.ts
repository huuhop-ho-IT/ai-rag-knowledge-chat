import { Module } from '@nestjs/common';
import { DocumentsController } from '../presentation/http/documents.controller';
import { IngestDocumentUseCase } from '../application/document/use-cases/ingest-document.use-case';
import { QueueModule } from '../infrastructure/queue/queue.module';

@Module({
  imports: [QueueModule],
  controllers: [DocumentsController],
  providers: [IngestDocumentUseCase],
})
export class DocumentsModule {}
