import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { PriceWaterfallAnalysis } from './entities/price-waterfall-analysis.entity';
import { PriceWaterfallStep } from './entities/price-waterfall-step.entity';
import { MarginLeakageFinding } from './entities/margin-leakage-finding.entity';
import { PriceOverrideAudit } from './entities/price-override-audit.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { PriceWaterfallService } from './services/price-waterfall.service';
import { PriceWaterfallController } from './controllers/price-waterfall.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PriceWaterfallAnalysis,
      PriceWaterfallStep,
      MarginLeakageFinding,
      PriceOverrideAudit,
      Organization,
      User,
    ]),
  ],
  controllers: [PriceWaterfallController],
  providers: [PriceWaterfallService],
  exports: [PriceWaterfallService, TypeOrmModule],
})
export class PriceWaterfallModule {}
