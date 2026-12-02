import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FederationController } from './api-federation.controller';
import { FederationService } from './services/federation.service';
import { FederatedSchema } from './entities/federated-schema.entity';
import { ApiGateway } from './entities/api-gateway.entity';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([FederatedSchema, ApiGateway]),
    AuditModule,
  ],
  controllers: [FederationController],
  providers: [FederationService],
  exports: [FederationService],
})
export class FederationModule {}