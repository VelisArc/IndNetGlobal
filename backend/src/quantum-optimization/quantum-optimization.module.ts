import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { QuantumOptimizationController } from './quantum-optimization.controller';
import { QuantumOptimizationService } from './quantum-optimization.service';
import { QuantumOptimizationJob } from './entities/quantum-optimization-job.entity';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([QuantumOptimizationJob]),
    AuditModule,
  ],
  controllers: [QuantumOptimizationController],
  providers: [QuantumOptimizationService],
  exports: [QuantumOptimizationService],
})
export class QuantumOptimizationModule {}