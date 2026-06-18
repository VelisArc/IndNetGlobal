import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocumentController } from './document.controller';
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

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      Document,
      DocumentVersion,
      DocumentAccess,
      ComplianceChecklist,
      ComplianceReview,
      DocumentOcr,
      DocumentWatermark,
      DocumentSignatureRequest,
    ]),
  ],
  controllers: [DocumentController],
  providers: [DocumentService],
  exports: [DocumentService],
})
export class DocumentModule {}
