import { Body, Controller, Get, HttpCode, HttpStatus, Inject, NotFoundException, Param, Post } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { IngestDocumentUseCase } from '../../application/document/use-cases/ingest-document.use-case';
import { IngestDocumentDto } from './dto/ingest-document.dto';
import { DOCUMENT_REPOSITORY } from '../../application/ports/repository.tokens';
import { IDocumentRepository } from '../../domain/document/repositories/document.repository.interface';

@ApiTags('documents')
@Controller('documents')
export class DocumentsController {
  constructor(
    private readonly ingestDocumentUseCase: IngestDocumentUseCase,
    @Inject(DOCUMENT_REPOSITORY) private readonly documentRepository: IDocumentRepository,
  ) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Ingest a document into the knowledge base',
    description:
      'Splits the document content into overlapping chunks, queues each chunk as an independent BullMQ job for embedding (with retry + exponential backoff), and stores the vectors in pgvector. The operation is async — this endpoint returns 202 immediately. Poll `GET /documents/:id` until `status` is `ready`.',
  })
  @ApiAcceptedResponse({
    description: 'Document accepted and queued for chunking + embedding',
    schema: {
      example: {
        id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        title: 'Refund Policy',
        status: 'pending',
        message: 'Document queued for chunking + embedding. Poll GET /documents/:id for status.',
      },
    },
  })
  async ingest(@Body() dto: IngestDocumentDto) {
    const document = await this.ingestDocumentUseCase.execute(dto);
    return {
      id: document.id,
      title: document.title,
      status: document.status,
      message: 'Document queued for chunking + embedding. Poll GET /documents/:id for status.',
    };
  }

  @Get()
  @ApiOperation({
    summary: 'List all documents',
    description: 'Returns every document in the knowledge base, newest first (id, title, source, status, chunkCount, createdAt).',
  })
  @ApiOkResponse({
    description: 'Document list (may be empty)',
    schema: {
      example: [
        {
          id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
          title: 'Refund Policy',
          source: 'https://example.com/faq',
          status: 'ready',
          chunkCount: 3,
          createdAt: '2026-07-15T03:09:00.000Z',
        },
      ],
    },
  })
  async list() {
    return this.documentRepository.findAll();
  }

  @Get('failed-jobs')
  @ApiOperation({
    summary: 'List failed embedding jobs (Dead Letter Queue)',
    description:
      'Returns jobs that exhausted all BullMQ retry attempts. Each entry has the original payload and the error message so you can diagnose and re-ingest if needed.',
  })
  @ApiOkResponse({
    description: 'List of failed embedding jobs (may be empty)',
    schema: {
      example: [
        {
          id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
          queueName: 'embedding-queue',
          jobId: '42',
          payload: { documentId: 'abc', chunkIndex: 0, content: '...' },
          error: 'connect ECONNREFUSED',
          attempts: 3,
          createdAt: '2026-07-15T03:09:00.000Z',
        },
      ],
    },
  })
  async failedJobs() {
    return this.documentRepository.findFailedJobs();
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get document status',
    description:
      'Poll this endpoint after ingestion. Status transitions: `pending` → `processing` → `ready` (or `failed`).',
  })
  @ApiParam({ name: 'id', description: 'Document UUID', example: '3fa85f64-5717-4562-b3fc-2c963f66afa6' })
  @ApiOkResponse({
    description: 'Document found',
    schema: {
      example: {
        id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        title: 'Refund Policy',
        source: 'https://example.com/faq',
        status: 'ready',
        chunkCount: 3,
        createdAt: '2026-07-15T03:09:00.000Z',
      },
    },
  })
  @ApiNotFoundResponse({ description: 'Document not found' })
  async get(@Param('id') id: string) {
    const document = await this.documentRepository.findById(id);
    if (!document) throw new NotFoundException(`Document ${id} not found`);
    return document;
  }
}
