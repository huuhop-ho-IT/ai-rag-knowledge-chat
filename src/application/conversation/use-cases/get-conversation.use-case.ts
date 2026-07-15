import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { IConversationRepository } from '../../../domain/conversation/repositories/conversation.repository.interface';
import { CONVERSATION_REPOSITORY } from '../../ports/repository.tokens';

@Injectable()
export class GetConversationUseCase {
  constructor(
    @Inject(CONVERSATION_REPOSITORY) private readonly conversationRepository: IConversationRepository,
  ) {}

  async execute(conversationId: string) {
    const conversation = await this.conversationRepository.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException(`Conversation ${conversationId} not found`);
    }
    return conversation;
  }
}
