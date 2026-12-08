import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { SecurityIncident, SecurityAlert } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { SecurityOperationsCenterService } from './services/security-operations-center.service';
import { SecurityOperationsCenterController } from './controllers/security-operations-center.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SecurityIncident,
      SecurityAlert,
      Organization,
      User,
    ]),
  ],
  controllers: [SecurityOperationsCenterController],
  providers: [SecurityOperationsCenterService],
  exports: [SecurityOperationsCenterService],
})
export class SecurityOperationsCenterModule {}
