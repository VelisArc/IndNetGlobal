import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomerSuccessController } from './customer-success.controller';
import { CustomerSuccessService } from './customer-success.service';
import { CustomerHealth, SuccessTask, HealthCheck } from './entities/customer-success.entity';
import { Customer } from './entities/customer.entity';
import { CustomerChurn } from './entities/customer-churn.entity';
import { CustomerHealthSnapshot } from './entities/customer-health.entity';
import { CustomerSuccessPlan } from './entities/customer-success-plan.entity';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      Customer,
      CustomerHealth,
      SuccessTask,
      HealthCheck,
      CustomerChurn,
      CustomerHealthSnapshot,
      CustomerSuccessPlan,
    ]),
  ],
  controllers: [CustomerSuccessController],
  providers: [CustomerSuccessService],
  exports: [CustomerSuccessService],
})
export class CustomerSuccessModule {}
