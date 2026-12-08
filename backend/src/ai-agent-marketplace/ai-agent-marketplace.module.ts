import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AiAgentMarketplaceService } from './services/ai-agent-marketplace.service';
import { AiAgentMarketplaceController } from './controllers/ai-agent-marketplace.controller';

import {
  AiAgentMarketplaceItem,
  AiAgentMarketplaceVersion,
  AiAgentMarketplaceReview,
  AiAgentMarketplaceInstallation,
  AiAgentMarketplaceFavorite,
  AiAgentMarketplaceCollection,
  AiAgentMarketplaceCollectionItem,
  AiAgentMarketplacePurchase,
  AiAgentMarketplaceAnalyticsEvent,
} from './entities/ai-agent-marketplace.entity';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { AiAgentOrchestrationModule } from '../ai-agent-orchestration/ai-agent-orchestration.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AiAgentMarketplaceItem,
      AiAgentMarketplaceVersion,
      AiAgentMarketplaceReview,
      AiAgentMarketplaceInstallation,
      AiAgentMarketplaceFavorite,
      AiAgentMarketplaceCollection,
      AiAgentMarketplaceCollectionItem,
      AiAgentMarketplacePurchase,
      AiAgentMarketplaceAnalyticsEvent,
      Organization,
      User,
    ]),
    NotificationsModule,
    forwardRef(() => AiAgentOrchestrationModule),
    AuthModule,
  ],
  controllers: [AiAgentMarketplaceController],
  providers: [AiAgentMarketplaceService],
  exports: [AiAgentMarketplaceService],
})
export class AiAgentMarketplaceModule {}