import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  ApiManagementKey,
  ApiVersion,
  ApiDoc,
} from './entities/api.entity';
import { ApiManagementController } from './api-management.controller';
import { ApiManagementService } from './api-management.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([ApiManagementKey, ApiVersion, ApiDoc]),
  ],
  controllers: [ApiManagementController],
  providers: [ApiManagementService],
  exports: [ApiManagementService],
})
export class ApiManagementModule {}
