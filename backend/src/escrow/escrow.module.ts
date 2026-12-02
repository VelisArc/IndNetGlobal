import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { PaymentTransaction } from '../payment/entities';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { EscrowMilestone } from './entities/escrow-milestone.entity';
import { EscrowMovement } from './entities/escrow-movement.entity';
import { EscrowController } from './escrow.controller';
import { EscrowService } from './escrow.service';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      EscrowMilestone,
      EscrowMovement,
      PurchaseOrder,
      PaymentTransaction,
    ]),
  ],
  controllers: [EscrowController],
  providers: [EscrowService],
  exports: [EscrowService],
})
export class EscrowModule {}
