import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BlockchainEscrowPaymentsController } from './blockchain-escrow-payments.controller';
import { BlockchainEscrowPaymentsService } from './blockchain-escrow-payments.service';
import { EscrowAgreement } from './entities/escrow-agreement.entity';
import { EscrowMilestone } from './entities/escrow-milestone.entity';
import { EscrowPayment } from './entities/escrow-payment.entity';
import { SmartContractDeployment } from './entities/smart-contract-deployment.entity';
import { DeliveryVerification } from './entities/delivery-verification.entity';
import { AuditModule } from '../audit/audit.module';
import { EnterpriseIntegrationBusModule } from '../enterprise-integration-bus/enterprise-integration-bus.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      EscrowAgreement,
      EscrowMilestone,
      EscrowPayment,
      SmartContractDeployment,
      DeliveryVerification,
    ]),
    AuditModule,
    EnterpriseIntegrationBusModule,
  ],
  controllers: [BlockchainEscrowPaymentsController],
  providers: [BlockchainEscrowPaymentsService],
  exports: [BlockchainEscrowPaymentsService],
})
export class BlockchainEscrowPaymentsModule {}
