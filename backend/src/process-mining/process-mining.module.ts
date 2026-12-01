import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProcessMiningController } from './process-mining.controller';
import { ProcessMiningService } from './process-mining.service';
import { ProcessEventLog } from './entities/process-event-log.entity';
import { ProcessModel } from './entities/process-model.entity';
import { ProcessVariant } from './entities/process-variant.entity';
import { ProcessBottleneck } from './entities/process-bottleneck.entity';
import { ConformanceResult } from './entities/conformance-result.entity';
import { AuditModule } from '../audit/audit.module';
import { EnterpriseIntegrationBusModule } from '../enterprise-integration-bus/enterprise-integration-bus.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProcessEventLog,
      ProcessModel,
      ProcessVariant,
      ProcessBottleneck,
      ConformanceResult,
    ]),
    AuditModule,
    EnterpriseIntegrationBusModule,
  ],
  controllers: [ProcessMiningController],
  providers: [ProcessMiningService],
  exports: [ProcessMiningService],
})
export class ProcessMiningModule {}
