import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { SupplyChainFinanceService } from './services/supply-chain-finance.service';
import { SupplyChainFinanceController } from './controllers/supply-chain-finance.controller';
import {
  SupplyChainFinanceProgram,
  DiscountOffer,
  EarlyPayment,
  FactoringArrangement,
  WorkingCapitalInsight,
} from './entities/index';
import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AiModule } from '../ai/ai.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SupplyChainFinanceProgram,
      DiscountOffer,
      EarlyPayment,
      FactoringArrangement,
      WorkingCapitalInsight,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    forwardRef(() => AuthModule),
    forwardRef(() => IamModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => AiModule),
  ],
  controllers: [SupplyChainFinanceController],
  providers: [SupplyChainFinanceService],
  exports: [SupplyChainFinanceService],
})
export class SupplyChainFinanceModule {}