import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  PrmDealRegistration,
  PrmEvent,
  PrmLeadDistribution,
  PrmMdfClaim,
  PrmMdfProgram,
  PrmPartner,
  PrmPartnerCertification,
} from './entities';
import { PrmController } from './prm.controller';
import { PrmService } from './prm.service';

/** Partner Relationship Management: partners, deal registration, MDF, certifications, lead distribution. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      PrmPartner,
      PrmDealRegistration,
      PrmMdfProgram,
      PrmMdfClaim,
      PrmLeadDistribution,
      PrmPartnerCertification,
      PrmEvent,
    ]),
  ],
  controllers: [PrmController],
  providers: [PrmService],
  exports: [PrmService],
})
export class PrmModule {}
