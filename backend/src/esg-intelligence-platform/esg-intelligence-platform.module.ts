import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ESGMetric, ESGMetricSnapshot } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { ESGIntelligencePlatformService } from './services/esg-intelligence-platform.service';
import { ESGIntelligencePlatformController } from './controllers/esg-intelligence-platform.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ESGMetric,
      ESGMetricSnapshot,
      Organization,
      User,
    ]),
  ],
  controllers: [ESGIntelligencePlatformController],
  providers: [ESGIntelligencePlatformService],
  exports: [ESGIntelligencePlatformService],
})
export class ESGIntelligencePlatformModule {}
