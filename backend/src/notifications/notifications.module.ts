import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotificationController } from './notification.controller';
import { NotificationService } from './services/notification.service';
import { Notification } from './entities/notification.entity';
import { Session } from '../auth/entities/session.entity';
import { User } from '../iam/entities/user.entity';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([Notification, Session, User])],
  controllers: [NotificationController],
  providers: [NotificationService],
  exports: [NotificationService],
})
export class NotificationsModule {}
