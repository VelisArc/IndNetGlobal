import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MultiCloudOrchestrationController } from './multi-cloud-orchestration.controller';
import { MultiCloudOrchestrationService } from './services/multi-cloud.service';
import { CloudProvider } from './entities/cloud-provider.entity';
import { DeploymentStrategy } from './entities/deployment-strategy.entity';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([CloudProvider, DeploymentStrategy]),
    AuditModule,
  ],
  controllers: [MultiCloudOrchestrationController],
  providers: [MultiCloudOrchestrationService],
  exports: [MultiCloudOrchestrationService],
})
export class MultiCloudOrchestrationModule {}