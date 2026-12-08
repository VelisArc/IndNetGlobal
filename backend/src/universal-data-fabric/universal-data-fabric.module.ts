import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { DataSource, DataSourceSync } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { UniversalDataFabricService } from './services/data-fabric.service';
import { UniversalDataFabricController } from './controllers/universal-data-fabric.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DataSource,
      DataSourceSync,
      Organization,
      User,
    ]),
  ],
  controllers: [UniversalDataFabricController],
  providers: [UniversalDataFabricService],
  exports: [UniversalDataFabricService],
})
export class UniversalDataFabricModule {}
