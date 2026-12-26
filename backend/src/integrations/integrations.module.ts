import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { IntegrationSubscription } from './entities/integration-subscription.entity';
import { IntegrationDelivery } from './entities/integration-delivery.entity';
import { IntegrationDeliveryService } from './integration-delivery.service';
import { IntegrationDeliveryController } from './integration-delivery.controller';

@Module({
  imports: [TypeOrmModule.forFeature([IntegrationSubscription, IntegrationDelivery]), AuthModule, AuditModule],
  providers: [IntegrationDeliveryService],
  controllers: [IntegrationDeliveryController],
})
export class IntegrationsModule {}
