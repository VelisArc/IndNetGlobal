import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { GoldenRecordService } from './golden-record.service';
import { GoldenRecordController } from './golden-record.controller';
import { GoldenRecord } from './entities/golden-record.entity';
import { SourceRecord } from './entities/source-record.entity';
import { MatchCandidate } from './entities/match-candidate.entity';
import { DataQualityIssue } from './entities/data-quality-issue.entity';
import { QualityRule } from './entities/quality-rule.entity';
import { MergeProposal } from './entities/merge-proposal.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { ActivityModule } from '../activity/activity.module';
import { DomainEventsModule } from '../events/domain-events.module';
import { IamModule } from '../iam/iam.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([GoldenRecord, SourceRecord, MatchCandidate, DataQualityIssue, QualityRule, MergeProposal, Organization, User]),
    AuditModule,
    ActivityModule,
    DomainEventsModule,
    forwardRef(() => IamModule),
    forwardRef(() => NotificationsModule),
  ],
  controllers: [GoldenRecordController],
  providers: [GoldenRecordService],
  exports: [GoldenRecordService],
})
export class GoldenRecordModule {}
