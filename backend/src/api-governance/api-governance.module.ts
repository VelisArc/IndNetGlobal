import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApiGovernanceController } from './api-governance.controller';
import { ApiGovernanceService } from './api-governance.service';
import { ApiDefinition } from './entities/api-definition.entity';
import { ApiVersion } from './entities/api-version.entity';
import { ApiContract } from './entities/api-contract.entity';
import { ApiPolicy } from './entities/api-policy.entity';
import { ApiQuota } from './entities/api-quota.entity';
import { ApiSla } from './entities/api-sla.entity';
import { ApiUsageLog } from './entities/api-usage-log.entity';
import { ApiDiscoveryService } from './services/api-discovery.service';
import { ApiClientWrapperService } from './services/api-client-wrapper.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ApiDefinition,
      ApiVersion,
      ApiContract,
      ApiPolicy,
      ApiQuota,
      ApiSla,
      ApiUsageLog,
    ]),
  ],
  controllers: [ApiGovernanceController],
  providers: [ApiGovernanceService, ApiDiscoveryService, ApiClientWrapperService],
  exports: [ApiGovernanceService, ApiDiscoveryService, ApiClientWrapperService],
})
export class ApiGovernanceModule {}