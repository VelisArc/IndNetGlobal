import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Lead } from './entities/lead.entity';
import { Opportunity } from './entities/opportunity.entity';
import { Contact } from './entities/contact.entity';
import { Account } from './entities/account.entity';
import { Activity } from './entities/activity.entity';
import { Quote } from './entities/quote.entity';
import { QuoteLine } from './entities/quote-line.entity';
import { CrmService } from './crm.service';
import { CrmController } from './crm.controller';
import { IamModule } from '../iam/iam.module';
import { CatalogModule } from '../catalog/catalog.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { DocumentModule } from '../document/document.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Lead,
      Opportunity,
      Contact,
      Account,
      Activity,
      Quote,
      QuoteLine,
    ]),
    IamModule,
    CatalogModule,
    NotificationsModule,
    DocumentModule,
    AuditModule,
  ],
  controllers: [CrmController],
  providers: [CrmService],
  exports: [CrmService],
})
export class CrmModule {}