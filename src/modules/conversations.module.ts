import { Module } from '@nestjs/common';
import { ConversationsController } from '../presentation/http/conversations.controller';
import { ChatGateway } from '../presentation/ws/chat.gateway';
import { CreateConversationUseCase } from '../application/conversation/use-cases/create-conversation.use-case';
import { GetConversationUseCase } from '../application/conversation/use-cases/get-conversation.use-case';
import { GetUsageUseCase } from '../application/conversation/use-cases/get-usage.use-case';
import { SendMessageUseCase } from '../application/conversation/use-cases/send-message.use-case';
import { LlmModule } from '../infrastructure/llm/llm.module';
import { AnalyticsInfraModule } from '../infrastructure/analytics/analytics.module';

@Module({
  imports: [LlmModule, AnalyticsInfraModule],
  controllers: [ConversationsController],
  providers: [ChatGateway, CreateConversationUseCase, GetConversationUseCase, GetUsageUseCase, SendMessageUseCase],
})
export class ConversationsModule {}
