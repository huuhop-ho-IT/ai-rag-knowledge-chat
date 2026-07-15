import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ITokenUsageRepository } from '../../../domain/conversation/repositories/conversation.repository.interface';
import { TOKEN_USAGE_REPOSITORY } from '../../ports/repository.tokens';
import { TokenUsageSnapshot } from '../../../domain/shared/value-objects/token-usage.vo';
import { AppConfig } from '../../../config/configuration';

@Injectable()
export class GetUsageUseCase {
  constructor(
    @Inject(TOKEN_USAGE_REPOSITORY) private readonly tokenUsageRepository: ITokenUsageRepository,
    private readonly configService: ConfigService<AppConfig, true>,
  ) {}

  async execute(userId: string): Promise<TokenUsageSnapshot> {
    const budget = this.configService.get('budget', { infer: true });
    const { tokensUsed, costUsd } = await this.tokenUsageRepository.getTodayUsage(userId);
    return new TokenUsageSnapshot(userId, tokensUsed, costUsd, budget.dailyTokens, budget.dailyCostUsd);
  }
}
