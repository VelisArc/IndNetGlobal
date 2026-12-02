import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApiManagementKey, ApiVersion, ApiDoc } from './entities';
import { ApiManagementController } from './controller';
import { ApiManagementService } from './service';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [TypeOrmModule.forFeature([ApiManagementKey, ApiVersion, ApiDoc]), AuditModule],
  controllers: [ApiManagementController],
  providers: [ApiManagementService],
  exports: [ApiManagementService],
})
export class ApiManagementModule {}
