import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ProcurementIntelligenceService } from './procurement-intelligence.service';
import { ProcurementIntelligenceController } from './procurement-intelligence.controller';
import { ProcurementIntelligenceInsight } from './entities/procurement-intelligence.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    EventEmitterModule,
    TypeOrmModule.forFeature([
      ProcurementIntelligenceInsight,
      Organization,
      User,
    ]),
    AuditModule,
    NotificationsModule,
    ActivityModule,
  ],
  controllers: [ProcurementIntelligenceController],
  providers: [ProcurementIntelligenceService],
  exports: [ProcurementIntelligenceService],
})
export class ProcurementIntelligenceModule {}
