import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { ChatMessage, ILlmProvider, LlmCompletionResult } from '../../application/ports/llm-provider.port';
import { AppConfig } from '../../config/configuration';

@Injectable()
export class OpenAiLlmProvider implements ILlmProvider {
  private readonly client: OpenAI;
  private readonly model: string;

  constructor(private readonly configService: ConfigService<AppConfig, true>) {
    const { apiKey, chatModel } = this.configService.get('openai', { infer: true });
    this.client = new OpenAI({ apiKey });
    this.model = chatModel;
  }

  async streamChatCompletion(
    messages: ChatMessage[],
    onToken: (token: string) => void,
  ): Promise<LlmCompletionResult> {
    const stream = await this.client.chat.completions.create({
      model: this.model,
      messages,
      stream: true,
      stream_options: { include_usage: true },
    });

    let content = '';
    let promptTokens = 0;
    let completionTokens = 0;

    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content;
      if (delta) {
        content += delta;
        onToken(delta);
      }
      if (chunk.usage) {
        promptTokens = chunk.usage.prompt_tokens;
        completionTokens = chunk.usage.completion_tokens;
      }
    }

    return { content, promptTokens, completionTokens };
  }
}
