import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { RevenueLeakageCase } from './entities/revenue-leakage-case.entity';
import { RevenueLeakageLineItem } from './entities/revenue-leakage-line-item.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { RevenueLeakageService } from './services/revenue-leakage.service';
import { RevenueLeakageController } from './controllers/revenue-leakage.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      RevenueLeakageCase,
      RevenueLeakageLineItem,
      Organization,
      User,
    ]),
  ],
  controllers: [RevenueLeakageController],
  providers: [RevenueLeakageService],
  exports: [RevenueLeakageService, TypeOrmModule],
})
export class RevenueLeakageModule {}
