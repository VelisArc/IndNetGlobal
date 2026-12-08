import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { ChangeRequest } from './entities/change-request.entity';
import { ChangeManagementController } from './change-management.controller';
import { ChangeManagementService } from './change-management.service';

@Module({
  imports: [AuditModule, TypeOrmModule.forFeature([ChangeRequest])],
  controllers: [ChangeManagementController],
  providers: [ChangeManagementService],
  exports: [ChangeManagementService],
})
export class ChangeManagementModule {}
