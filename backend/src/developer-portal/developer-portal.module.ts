import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeveloperPortalService } from './services/developer-portal.service';
import { DeveloperPortalController } from './controllers/developer-portal.controller';
import {
  APIProduct,
  APISubscription,
  APIUsageLog,
  APIDocument,
  SDK,
  MarketplaceItem,
  MarketplaceReview,
  MarketplaceInstallation,
  DeveloperProfile,
  APIKey,
} from './entities/developer-portal.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      APIProduct,
      APISubscription,
      APIUsageLog,
      APIDocument,
      SDK,
      MarketplaceItem,
      MarketplaceReview,
      MarketplaceInstallation,
      DeveloperProfile,
      APIKey,
    ]),
    AuditModule,
    NotificationsModule,
  ],
  providers: [DeveloperPortalService],
  controllers: [DeveloperPortalController],
  exports: [DeveloperPortalService],
})
export class DeveloperPortalModule {}