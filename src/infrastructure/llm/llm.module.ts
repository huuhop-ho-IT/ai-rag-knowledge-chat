import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LLM_PROVIDER } from '../../application/ports/llm-provider.port';
import { EMBEDDING_PROVIDER } from '../../application/ports/embedding-provider.port';
import { MockLlmProvider } from './mock-llm.provider';
import { OpenAiLlmProvider } from './openai-llm.provider';
import { MockEmbeddingProvider } from '../embedding/mock-embedding.provider';
import { OpenAiEmbeddingProvider } from '../embedding/openai-embedding.provider';
import { AppConfig } from '../../config/configuration';

@Module({
  providers: [
    MockLlmProvider,
    OpenAiLlmProvider,
    MockEmbeddingProvider,
    OpenAiEmbeddingProvider,
    {
      provide: LLM_PROVIDER,
      useFactory: (configService: ConfigService<AppConfig, true>, mock: MockLlmProvider, openai: OpenAiLlmProvider) =>
        configService.get('llmProvider', { infer: true }) === 'openai' ? openai : mock,
      inject: [ConfigService, MockLlmProvider, OpenAiLlmProvider],
    },
    {
      provide: EMBEDDING_PROVIDER,
      useFactory: (
        configService: ConfigService<AppConfig, true>,
        mock: MockEmbeddingProvider,
        openai: OpenAiEmbeddingProvider,
      ) => (configService.get('llmProvider', { infer: true }) === 'openai' ? openai : mock),
      inject: [ConfigService, MockEmbeddingProvider, OpenAiEmbeddingProvider],
    },
  ],
  exports: [LLM_PROVIDER, EMBEDDING_PROVIDER],
})
export class LlmModule {}
