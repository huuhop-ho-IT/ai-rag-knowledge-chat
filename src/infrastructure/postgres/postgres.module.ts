import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';
import { PG_POOL } from './postgres.constants';
import { AppConfig } from '../../config/configuration';
import { DocumentPostgresRepository } from './repositories/document.postgres.repository';
import { DocumentChunkPostgresRepository } from './repositories/document-chunk.postgres.repository';
import { ConversationPostgresRepository } from './repositories/conversation.postgres.repository';
import { TokenUsagePostgresRepository } from './repositories/token-usage.postgres.repository';
import {
  CONVERSATION_REPOSITORY,
  DOCUMENT_CHUNK_REPOSITORY,
  DOCUMENT_REPOSITORY,
  TOKEN_USAGE_REPOSITORY,
} from '../../application/ports/repository.tokens';

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      useFactory: (configService: ConfigService<AppConfig, true>) =>
        new Pool({ connectionString: configService.get('databaseUrl', { infer: true }) }),
      inject: [ConfigService],
    },
    { provide: DOCUMENT_REPOSITORY, useClass: DocumentPostgresRepository },
    { provide: DOCUMENT_CHUNK_REPOSITORY, useClass: DocumentChunkPostgresRepository },
    { provide: CONVERSATION_REPOSITORY, useClass: ConversationPostgresRepository },
    { provide: TOKEN_USAGE_REPOSITORY, useClass: TokenUsagePostgresRepository },
  ],
  exports: [PG_POOL, DOCUMENT_REPOSITORY, DOCUMENT_CHUNK_REPOSITORY, CONVERSATION_REPOSITORY, TOKEN_USAGE_REPOSITORY],
})
export class PostgresModule {}
