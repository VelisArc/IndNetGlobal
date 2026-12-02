import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { CustomerPortalController } from './customer-portal.controller';
import { CustomerPortalService } from './customer-portal.service';
import { CustomerPortalEntity } from './entities/customer-portal.entity';
import { CustomerPortalSettingsEntity } from './entities/customer-portal-settings.entity';
import { CustomerPortalAccessLogEntity } from './entities/customer-portal-access-log.entity';
import { CustomerPortalNotificationEntity } from './entities/customer-portal-notification.entity';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    TypeOrmModule.forFeature([
      CustomerPortalEntity,
      CustomerPortalSettingsEntity,
      CustomerPortalAccessLogEntity,
      CustomerPortalNotificationEntity,
    ]),
    AuthModule,
    AuditModule,
    NotificationsModule,
  ],
  controllers: [CustomerPortalController],
  providers: [CustomerPortalService],
  exports: [CustomerPortalService],
})
export class CustomerPortalModule {}