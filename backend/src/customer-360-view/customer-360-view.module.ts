import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Customer360Profile } from './entities/customer-360-profile.entity';
import { CustomerInteraction } from '../customer-success/entities/customer-interaction.entity';
import { CustomerHealthScore } from '../customer-health-scoring/entities/customer-health-score.entity';
import { CustomerSegmentEntity as CustomerSegment } from '../customer-data-platform/entities/customer-segment.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { Customer360Service } from './services/customer-360.service';
import { Customer360Controller } from './controllers/customer-360.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Customer360Profile,
      CustomerInteraction,
      CustomerHealthScore,
      CustomerSegment,
      Organization,
      User,
    ]),
  ],
  controllers: [Customer360Controller],
  providers: [Customer360Service],
  exports: [Customer360Service, TypeOrmModule],
})
export class Customer360ViewModule {}
