import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SecurityAuditService } from './security-audit.service';
import { SecurityAuditController } from './security-audit.controller';
import { SecurityAuditLog } from './entities/security-audit-log.entity';

@Module({
  imports: [TypeOrmModule.forFeature([SecurityAuditLog])],
  controllers: [SecurityAuditController],
  providers: [SecurityAuditService],
  exports: [SecurityAuditService],
})
export class AdvancedSecurityAuditModule {}