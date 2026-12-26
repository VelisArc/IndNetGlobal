import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocumentController } from './document.controller';
import { PublicSignatureController } from './public-signature.controller';
import { DocumentService } from './document.service';
import { DocumentSharingService } from './document-sharing.service';
import { DocumentSharingController } from './document-sharing.controller';
import { DocumentHold } from './entities/document-hold.entity';
import { DocumentHoldService } from './document-hold.service';
import { DocumentEvidenceService } from './document-evidence.service';
import { DocumentHoldController } from './document-hold.controller';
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
      DocumentHold,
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
  controllers: [DocumentController, PublicSignatureController, DocumentHoldController, DocumentSharingController],
  providers: [DocumentService, DocumentHoldService, DocumentEvidenceService, DocumentSharingService],
  exports: [DocumentService],
})
export class DocumentModule {}
