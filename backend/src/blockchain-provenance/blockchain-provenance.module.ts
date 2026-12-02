import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BlockchainProvenanceService } from './blockchain-provenance.service';
import { BlockchainProvenanceController } from './blockchain-provenance.controller';
import { ProvenanceRecord } from './entities/provenance-record.entity';
import { ProvenanceEvent } from './entities/provenance-event.entity';
import { SmartContract } from './entities/smart-contract.entity';
import { BlockchainTransaction } from './entities/blockchain-transaction.entity';
import { BlockchainNetwork } from './entities/blockchain-network.entity';
import { ProductTraceability } from './entities/product-traceability.entity';
import { ProvenanceCertificate } from './entities/provenance-certificate.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProvenanceRecord,
      ProvenanceEvent,
      SmartContract,
      BlockchainTransaction,
      BlockchainNetwork,
      ProductTraceability,
      ProvenanceCertificate,
      Organization,
      User,
      Product,
    ]),
  ],
  controllers: [BlockchainProvenanceController],
  providers: [BlockchainProvenanceService],
  exports: [BlockchainProvenanceService],
})
export class BlockchainProvenanceModule {}