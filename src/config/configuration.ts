export interface AppConfig {
  port: number;
  nodeEnv: string;
  corsOrigin: string;
  databaseUrl: string;
  embeddingDim: number;
  redis: { host: string; port: number; password?: string };
  llmProvider: 'mock' | 'openai';
  openai: { apiKey: string; chatModel: string; embeddingModel: string };
  rateLimit: { perMinute: number };
  budget: { dailyTokens: number; dailyCostUsd: number; pricePer1kTokensUsd: number };
  rag: { topK: number; chunkSize: number; chunkOverlap: number; historyWindow: number };
  cache: { responseTtlSeconds: number };
}

export default (): AppConfig => ({
  port: parseInt(process.env.PORT || '3002', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgresql://gateway:gateway_secret@localhost:5434/ai_support_gateway',
  embeddingDim: parseInt(process.env.PGVECTOR_EMBEDDING_DIM || '1536', 10),
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6380', 10),
    password: process.env.REDIS_PASSWORD || undefined,
  },
  llmProvider: (process.env.LLM_PROVIDER as 'mock' | 'openai') || 'mock',
  openai: {
    apiKey: process.env.OPENAI_API_KEY || '',
    chatModel: process.env.OPENAI_CHAT_MODEL || 'gpt-4o-mini',
    embeddingModel: process.env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-small',
  },
  rateLimit: {
    perMinute: parseInt(process.env.RATE_LIMIT_PER_MINUTE || '20', 10),
  },
  budget: {
    dailyTokens: parseInt(process.env.DAILY_TOKEN_BUDGET || '50000', 10),
    dailyCostUsd: parseFloat(process.env.DAILY_COST_BUDGET_USD || '2.0'),
    pricePer1kTokensUsd: parseFloat(process.env.PRICE_PER_1K_TOKENS_USD || '0.00015'),
  },
  rag: {
    topK: parseInt(process.env.RAG_TOP_K || '4', 10),
    chunkSize: parseInt(process.env.RAG_CHUNK_SIZE || '800', 10),
    chunkOverlap: parseInt(process.env.RAG_CHUNK_OVERLAP || '100', 10),
    historyWindow: parseInt(process.env.CONVERSATION_HISTORY_WINDOW || '6', 10),
  },
  cache: {
    responseTtlSeconds: parseInt(process.env.RESPONSE_CACHE_TTL_SECONDS || '300', 10),
  },
});
