import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { CarbonProject, CarbonCredit } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { CarbonCreditTradingService } from './services/carbon-credit-trading.service';
import { CarbonCreditTradingController } from './controllers/carbon-credit-trading.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CarbonProject,
      CarbonCredit,
      Organization,
      User,
    ]),
  ],
  controllers: [CarbonCreditTradingController],
  providers: [CarbonCreditTradingService],
  exports: [CarbonCreditTradingService],
})
export class CarbonCreditTradingModule {}
