import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { Inquiry } from '../subscription/entities/subscription.entity';
import { CrmActivity } from './entities/crm-activity.entity';
import { CrmContact } from './entities/crm-contact.entity';
import { CrmDeal } from './entities/crm-deal.entity';
import { CrmController } from './crm.controller';
import { CrmService } from './crm.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([CrmContact, CrmDeal, CrmActivity, Inquiry]),
  ],
  controllers: [CrmController],
  providers: [CrmService],
  exports: [CrmService],
})
export class CrmModule {}