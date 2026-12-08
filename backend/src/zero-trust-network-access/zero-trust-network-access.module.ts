import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { TrustPolicy, TrustEvaluation } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { ZeroTrustNetworkAccessService } from './services/zero-trust-network-access.service';
import { ZeroTrustNetworkAccessController } from './controllers/zero-trust-network-access.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      TrustPolicy,
      TrustEvaluation,
      Organization,
      User,
    ]),
  ],
  controllers: [ZeroTrustNetworkAccessController],
  providers: [ZeroTrustNetworkAccessService],
  exports: [ZeroTrustNetworkAccessService],
})
export class ZeroTrustNetworkAccessModule {}
