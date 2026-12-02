import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { CampaignsController } from './campaigns.controller';
import { CampaignsService } from './campaigns.service';
import { Campaign } from './entities/campaign.entity';
import { CampaignSegment } from './entities/campaign-segment.entity';
import { CampaignVariant } from './entities/campaign-variant.entity';
import { CampaignSend } from './entities/campaign-send.entity';
import { CampaignEvent } from './entities/campaign-event.entity';
import { SuppressionEntry } from './entities/suppression-entry.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Campaign,
      CampaignSegment,
      CampaignVariant,
      CampaignSend,
      CampaignEvent,
      SuppressionEntry,
    ]),
    AuditModule,
  ],
  controllers: [CampaignsController],
  providers: [CampaignsService],
  exports: [CampaignsService],
})
export class CampaignsModule {}
