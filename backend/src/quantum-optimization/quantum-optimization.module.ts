import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { QuantumOptimizationService } from './services/quantum-optimization.service';
import { QuantumOptimizationController } from './controllers/quantum-optimization.controller';

import {
  QuantumOptimizationJob,
  QuantumOptimizationIteration,
  QuantumOptimizationComparison,
  QuantumBackend,
  QuantumCircuit,
  QuantumOptimizationTemplate,
  QuantumMLModel,
} from './entities/quantum-optimization.entity';

import { Organization } from '../iam/entities/organization.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      QuantumOptimizationJob,
      QuantumOptimizationIteration,
      QuantumOptimizationComparison,
      QuantumBackend,
      QuantumCircuit,
      QuantumOptimizationTemplate,
      QuantumMLModel,
      Organization,
    ]),
    NotificationsModule,
    AuthModule,
  ],
  controllers: [QuantumOptimizationController],
  providers: [QuantumOptimizationService],
  exports: [QuantumOptimizationService],
})
export class QuantumOptimizationModule {}