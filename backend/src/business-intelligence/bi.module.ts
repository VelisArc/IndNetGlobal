import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { BiService } from './bi.service';
import { BiController } from './bi.controller';
import { BiDashboard } from './entities/bi-dashboard.entity';
import { BiReport } from './entities/bi-report.entity';
import { BiDataset } from './entities/bi-dataset.entity';
import { BiDatasetRecord } from './entities/bi-dataset-record.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { UtilsModule } from '../utils/utils.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      BiDashboard,
      BiReport,
      BiDataset,
      BiDatasetRecord,
      Organization,
      User,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    forwardRef(() => AuthModule),
    forwardRef(() => IamModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
    forwardRef(() => UtilsModule),
  ],
  controllers: [BiController],
  providers: [BiService],
  exports: [BiService],
})
export class BiModule {}
