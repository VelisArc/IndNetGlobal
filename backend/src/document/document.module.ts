import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocumentController } from './document.controller';
import { PublicSignatureController } from './public-signature.controller';
import { DocumentService } from './document.service';
import {
  Document,
  DocumentVersion,
  DocumentAccess,
  ComplianceChecklist,
  ComplianceReview,
  DocumentOcr,
  DocumentWatermark,
  DocumentSignatureRequest,
} from './entities';
import { AuditModule } from '../audit/audit.module';
import { EntitlementsModule } from '../entitlements/entitlements.module';
import { User } from '../iam/entities/user.entity';

@Module({
  imports: [
    AuditModule,
    EntitlementsModule,
    TypeOrmModule.forFeature([
      Document,
      DocumentVersion,
      DocumentAccess,
      ComplianceChecklist,
      ComplianceReview,
      DocumentOcr,
      DocumentWatermark,
      DocumentSignatureRequest,
      User,
    ]),
  ],
  controllers: [DocumentController, PublicSignatureController],
  providers: [DocumentService],
  exports: [DocumentService],
})
export class DocumentModule {}
