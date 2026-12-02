import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { DeniedPartyList } from './entities/denied-party-list.entity';
import { DeniedPartyEntry } from './entities/denied-party-entry.entity';
import { ScreeningRecord } from './entities/screening-record.entity';
import { ScreeningMatch } from './entities/screening-match.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { DeniedPartyScreeningService } from './services/denied-party-screening.service';
import { DeniedPartyScreeningController } from './controllers/denied-party-screening.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DeniedPartyList,
      DeniedPartyEntry,
      ScreeningRecord,
      ScreeningMatch,
      Organization,
      User,
    ]),
  ],
  controllers: [DeniedPartyScreeningController],
  providers: [DeniedPartyScreeningService],
  exports: [DeniedPartyScreeningService, TypeOrmModule],
})
export class DeniedPartyScreeningModule {}
