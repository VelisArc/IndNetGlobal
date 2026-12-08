import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { QuantumCryptoKey, CryptoOperation } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { QuantumReadyCryptoService } from './services/quantum-ready-crypto.service';
import { QuantumReadyCryptoController } from './controllers/quantum-ready-crypto.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      QuantumCryptoKey,
      CryptoOperation,
      Organization,
      User,
    ]),
  ],
  controllers: [QuantumReadyCryptoController],
  providers: [QuantumReadyCryptoService],
  exports: [QuantumReadyCryptoService],
})
export class QuantumReadyCryptoModule {}
