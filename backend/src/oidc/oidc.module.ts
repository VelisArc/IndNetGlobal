import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { OidcProvider, OidcSession } from './entities/oidc-entities';
import { OidcService } from './services/oidc.service';
import { OidcController } from './oidc.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([OidcProvider, OidcSession]),
    AuditModule,
    NotificationsModule,
  ],
  providers: [OidcService],
  controllers: [OidcController],
  exports: [OidcService],
})
export class OidcModule {}
