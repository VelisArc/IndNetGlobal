import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { DataGovernancePolicy, DataGovernanceViolation } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { DataMeshGovernanceService } from './services/data-mesh-governance.service';
import { DataMeshGovernanceController } from './controllers/data-mesh-governance.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DataGovernancePolicy,
      DataGovernanceViolation,
      Organization,
      User,
    ]),
  ],
  controllers: [DataMeshGovernanceController],
  providers: [DataMeshGovernanceService],
  exports: [DataMeshGovernanceService],
})
export class DataMeshGovernanceModule {}
