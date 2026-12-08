import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { DelegationRule } from './entities/delegation-rule.entity';
import { DelegationRequest } from './entities/delegation-request.entity';
import { AuthorityMatrix } from './entities/authority-matrix.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { DelegationAuthorityService } from './services/delegation-authority.service';
import { DelegationAuthorityController } from './controllers/delegation-authority.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DelegationRule,
      DelegationRequest,
      AuthorityMatrix,
      Organization,
      User,
    ]),
  ],
  controllers: [DelegationAuthorityController],
  providers: [DelegationAuthorityService],
  exports: [DelegationAuthorityService, TypeOrmModule],
})
export class DelegationAuthorityModule {}
