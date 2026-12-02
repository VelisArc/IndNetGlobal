import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { PushNotificationsController } from './controller';
import { PushNotificationsService } from './service';
import { PushCampaign, PushDevice, PushNotification } from './entities';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([PushDevice, PushCampaign, PushNotification]),
  ],
  controllers: [PushNotificationsController],
  providers: [PushNotificationsService],
  exports: [PushNotificationsService],
})
export class PushNotificationsModule {}
