import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomerDataPlatformController } from './customer-data-platform.controller';
import { CustomerDataPlatformService } from './customer-data-platform.service';
import { CustomerProfile } from './entities/customer-profile.entity';
import { CustomerEvent } from './entities/customer-event.entity';
import { CustomerSegmentEntity } from './entities/customer-segment.entity';
import { SegmentMembership } from './entities/segment-membership.entity';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      CustomerProfile,
      CustomerEvent,
      CustomerSegmentEntity,
      SegmentMembership,
    ]),
  ],
  controllers: [CustomerDataPlatformController],
  providers: [CustomerDataPlatformService],
  exports: [CustomerDataPlatformService],
})
export class CustomerDataPlatformModule {}
