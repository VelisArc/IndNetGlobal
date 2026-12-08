import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FpnaPlan } from './entities/fpna-plan.entity';
import { FpnaBudgetLine } from './entities/fpna-budget-line.entity';
import { FpnaScenario } from './entities/fpna-scenario.entity';
import { FpnaVarianceAlert } from './entities/fpna-variance-alert.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { FpnaService } from './services/fpna.service';
import { FpnaController } from './controllers/fpna.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      FpnaPlan,
      FpnaBudgetLine,
      FpnaScenario,
      FpnaVarianceAlert,
      Organization,
      User,
    ]),
    AuditModule,
  ],
  controllers: [FpnaController],
  providers: [FpnaService],
  exports: [FpnaService, TypeOrmModule],
})
export class FpnaModule {}
