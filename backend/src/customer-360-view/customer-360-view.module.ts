import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Customer360Profile, CustomerInteraction, CustomerHealthScore, CustomerSegment } from './entities';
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
