import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ReconciliationRun, ReconciliationMatch } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { AutomatedReconciliationEngineService } from './services/automated-reconciliation-engine.service';
import { AutomatedReconciliationEngineController } from './controllers/automated-reconciliation-engine.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ReconciliationRun,
      ReconciliationMatch,
      Organization,
      User,
    ]),
  ],
  controllers: [AutomatedReconciliationEngineController],
  providers: [AutomatedReconciliationEngineService],
  exports: [AutomatedReconciliationEngineService],
})
export class AutomatedReconciliationEngineModule {}
