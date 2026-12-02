import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SamlLoginSession } from './entities/saml-login-session.entity';
import { SamlProvider } from './entities/saml-provider.entity';
import { User } from '../iam/entities/user.entity';
import { SamlService } from './sso-saml.service';
import { SamlController } from './sso-saml.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([SamlProvider, SamlLoginSession, User]),
    AuthModule,
    AuditModule,
    NotificationsModule,
  ],
  providers: [SamlService],
  controllers: [SamlController],
  exports: [SamlService],
})
export class SsoSamlModule {}
