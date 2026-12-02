import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { MftService } from './mft.service';
import { MftController } from './mft.controller';

import { MftConnection, MftTransfer, MftMessage } from './entities';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([MftConnection, MftTransfer, MftMessage, Organization, User]),
    EventEmitterModule.forRoot(),
    AuditModule,
  ],
  controllers: [MftController],
  providers: [MftService],
  exports: [MftService],
})
export class MftModule {}
