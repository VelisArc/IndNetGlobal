import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ChannelPartnerService } from './channel-partner.service';
import { ChannelPartnerController } from './channel-partner.controller';
import {
  ChannelPartner,
  PartnerProgram,
  DealRegistration,
  PartnerCommission,
} from './entities/channel-partner.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    TypeOrmModule.forFeature([
      ChannelPartner,
      PartnerProgram,
      DealRegistration,
      PartnerCommission,
      Organization,
      User,
    ]),
    AuditModule,
    NotificationsModule,
  ],
  providers: [ChannelPartnerService],
  controllers: [ChannelPartnerController],
  exports: [ChannelPartnerService],
})
export class ChannelPartnerModule {}
