import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EsignatureController } from './esignature.controller';
import { EsignatureService } from './services/esignature.service';
import { SignatureRequest } from './entities/signature-request.entity';
import { Signature } from './entities/signature.entity';
import { SignedDocument } from './entities/signed-document.entity';
import { SigningCertificate } from './entities/signing-certificate.entity';
import { SignatureAuditLog } from './entities/signature-audit-log.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { ActivityModule } from '../activity/activity.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    TypeOrmModule.forFeature([
      SignatureRequest,
      Signature,
      SignedDocument,
      SigningCertificate,
      SignatureAuditLog,
      Organization,
      User,
    ]),
    AuditModule,
    ActivityModule,
    NotificationsModule,
  ],
  controllers: [EsignatureController],
  providers: [EsignatureService],
  exports: [EsignatureService],
})
export class EsignatureModule {}
