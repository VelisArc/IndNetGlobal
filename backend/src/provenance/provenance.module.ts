import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';

import {
  ProvenanceAsset,
  ProvenanceCertificate,
  ProvenanceEvent,
  ProvenanceVerification,
} from './entities/provenance.entity';
import { ProvenanceController } from './provenance.controller';
import { ProvenancePublicController } from './provenance-public.controller';
import { ProvenanceService } from './provenance.service';

/**
 * Blockchain-style provenance ledger for assets, custody events and
 * shareable integrity certificates. Fully tenant-scoped; the public controller
 * exposes verification only.
 */
@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      ProvenanceAsset,
      ProvenanceEvent,
      ProvenanceCertificate,
      ProvenanceVerification,
    ]),
  ],
  controllers: [ProvenanceController, ProvenancePublicController],
  providers: [ProvenanceService],
  exports: [ProvenanceService],
})
export class ProvenanceModule {}
