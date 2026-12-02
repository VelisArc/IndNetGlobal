import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { CrmContact } from '../crm/entities/crm-contact.entity';
import { CrmDeal } from '../crm/entities/crm-deal.entity';
import { LeadScore } from './entities/lead-score.entity';
import { EmailTemplate } from './entities/email-template.entity';
import { SalesCampaign } from './entities/sales-campaign.entity';
import { DealRotAlert } from './entities/deal-rot-alert.entity';
import { LeadScoringController } from './lead-scoring.controller';
import { LeadScoringService } from './lead-scoring.service';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      LeadScore,
      EmailTemplate,
      SalesCampaign,
      DealRotAlert,
      CrmContact,
      CrmDeal,
    ]),
  ],
  controllers: [LeadScoringController],
  providers: [LeadScoringService],
  exports: [LeadScoringService],
})
export class LeadScoringModule {}
