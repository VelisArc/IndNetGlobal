import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { MaintenanceAsset, MaintenanceEvent } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { PredictiveMaintenanceMlService } from './services/predictive-maintenance-ml.service';
import { PredictiveMaintenanceMlController } from './controllers/predictive-maintenance-ml.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MaintenanceAsset,
      MaintenanceEvent,
      Organization,
      User,
    ]),
  ],
  controllers: [PredictiveMaintenanceMlController],
  providers: [PredictiveMaintenanceMlService],
  exports: [PredictiveMaintenanceMlService],
})
export class PredictiveMaintenanceMlModule {}
