import { Module } from '@nestjs/common';
import { AnalyticsController } from '../presentation/http/analytics.controller';
import { AnalyticsInfraModule } from '../infrastructure/analytics/analytics.module';
import { GetUsageUseCase } from '../application/conversation/use-cases/get-usage.use-case';

@Module({
  imports: [AnalyticsInfraModule],
  controllers: [AnalyticsController],
  providers: [GetUsageUseCase],
})
export class AnalyticsModule {}
