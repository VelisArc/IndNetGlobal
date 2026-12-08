import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { PqcKey } from './entities/pqc-key.entity';
import { PostQuantumCryptoController } from './post-quantum-crypto.controller';
import { PostQuantumCryptoService } from './post-quantum-crypto.service';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([PqcKey]),
  ],
  controllers: [PostQuantumCryptoController],
  providers: [PostQuantumCryptoService],
  exports: [PostQuantumCryptoService],
})
export class PostQuantumCryptoModule {}
