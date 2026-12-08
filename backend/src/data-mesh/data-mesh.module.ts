import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { DataDomain, DataDomainContract } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { DataMeshService } from './services/data-mesh.service';
import { DataMeshController } from './controllers/data-mesh.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DataDomain,
      DataDomainContract,
      Organization,
      User,
    ]),
  ],
  controllers: [DataMeshController],
  providers: [DataMeshService],
  exports: [DataMeshService],
})
export class DataMeshModule {}
