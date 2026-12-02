import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { SmartContract } from './entities/smart-contract.entity';
import { BlockchainSmartContractsController } from './blockchain-smart-contracts.controller';
import { BlockchainSmartContractsService } from './blockchain-smart-contracts.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([SmartContract]),
  ],
  controllers: [BlockchainSmartContractsController],
  providers: [BlockchainSmartContractsService],
  exports: [BlockchainSmartContractsService],
})
export class BlockchainSmartContractsModule {}
