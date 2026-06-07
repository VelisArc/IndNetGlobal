import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotificationController } from './notification.controller';
import { NotificationService } from './services/notification.service';
import { Notification } from './entities/notification.entity';
import { JwtModule } from '@nestjs/jwt';
import { Session } from '../auth/entities/session.entity';
import { User } from '../iam/entities/user.entity';
import { SessionService } from '../auth/services/session.service';
import { JwtUtil } from '../utils/jwt.util';
import { appConfig } from '../config/app.config';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([Notification, Session, User]),
    JwtModule.register({
      secret: appConfig.jwtSecret,
      signOptions: { expiresIn: appConfig.jwtExpiresIn } as any,
    }),
  ],
  controllers: [NotificationController],
  providers: [NotificationService, SessionService, JwtUtil],
  exports: [NotificationService],
})
export class NotificationsModule {}
