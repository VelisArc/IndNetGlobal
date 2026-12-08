import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { BlockchainToken, TokenTransfer } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { BlockchainTokenizationService } from './services/blockchain-tokenization.service';
import { BlockchainTokenizationController } from './controllers/blockchain-tokenization.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      BlockchainToken,
      TokenTransfer,
      Organization,
      User,
    ]),
  ],
  controllers: [BlockchainTokenizationController],
  providers: [BlockchainTokenizationService],
  exports: [BlockchainTokenizationService],
})
export class BlockchainTokenizationModule {}
