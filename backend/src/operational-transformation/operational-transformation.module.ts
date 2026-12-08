import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { OtDocument, OtOperation } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { OperationalTransformationService } from './services/operational-transformation.service';
import { OperationalTransformationController } from './controllers/operational-transformation.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      OtDocument,
      OtOperation,
      Organization,
      User,
    ]),
  ],
  controllers: [OperationalTransformationController],
  providers: [OperationalTransformationService],
  exports: [OperationalTransformationService],
})
export class OperationalTransformationModule {}
