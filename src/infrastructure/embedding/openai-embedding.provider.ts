import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { IEmbeddingProvider } from '../../application/ports/embedding-provider.port';
import { AppConfig } from '../../config/configuration';

@Injectable()
export class OpenAiEmbeddingProvider implements IEmbeddingProvider {
  readonly dimensions = 1536;
  private readonly client: OpenAI;
  private readonly model: string;

  constructor(private readonly configService: ConfigService<AppConfig, true>) {
    const { apiKey, embeddingModel } = this.configService.get('openai', { infer: true });
    this.client = new OpenAI({ apiKey });
    this.model = embeddingModel;
  }

  async embed(text: string): Promise<number[]> {
    const [vector] = await this.embedBatch([text]);
    return vector;
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    const response = await this.client.embeddings.create({ model: this.model, input: texts });
    return response.data.map((d) => d.embedding);
  }
}
