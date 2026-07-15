import { Inject, Injectable } from '@nestjs/common';
import { IConversationRepository } from '../../../domain/conversation/repositories/conversation.repository.interface';
import { CONVERSATION_REPOSITORY } from '../../ports/repository.tokens';
import { AnalyticsService } from '../../../infrastructure/analytics/analytics.service';

@Injectable()
export class CreateConversationUseCase {
  constructor(
    @Inject(CONVERSATION_REPOSITORY) private readonly conversationRepository: IConversationRepository,
    private readonly analyticsService: AnalyticsService,
  ) {}

  async execute(userId: string, channel: string) {
    const conversation = await this.conversationRepository.create(userId, channel);
    await this.analyticsService.recordConversationCreated();
    return conversation;
  }
}
