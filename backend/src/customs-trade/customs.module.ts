import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  CertificateOfOrigin,
  CustomsDeclaration,
  CustomsEvent,
  DutyAssessment,
  HsClassification,
  RestrictedPartyScreening,
} from './entities';
import { CustomsController } from './customs.controller';
import { CustomsService } from './customs.service';

/**
 * Global trade management: HS classification master, customs declarations,
 * duty assessment, restricted-party screening and certificates of origin.
 */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      CustomsDeclaration,
      DutyAssessment,
      HsClassification,
      RestrictedPartyScreening,
      CertificateOfOrigin,
      CustomsEvent,
    ]),
  ],
  controllers: [CustomsController],
  providers: [CustomsService],
  exports: [CustomsService],
})
export class CustomsModule {}