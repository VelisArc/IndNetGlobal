import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SecurityAuditService } from './services/security-audit.service';
import { SecurityAuditController } from './controllers/security-audit.controller';
import { SecurityAuditLog } from './entities/security-audit-log.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { RealtimeModule } from '../realtime/realtime.module';

@Module({
  imports: [
    AuditModule,
    NotificationsModule,
    RealtimeModule,
    TypeOrmModule.forFeature([SecurityAuditLog]),
  ],
  controllers: [SecurityAuditController],
  providers: [SecurityAuditService],
  exports: [SecurityAuditService, TypeOrmModule],
})
export class SecurityAuditModule {}