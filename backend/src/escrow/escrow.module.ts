import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { PaymentTransaction } from '../payment/entities';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { EscrowController } from './escrow.controller';
import { EscrowService } from './escrow.service';
import { EscrowMilestone } from './entities/escrow-milestone.entity';
import { EscrowMovement } from './entities/escrow-movement.entity';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      EscrowMilestone,
      EscrowMovement,
      // Read-only: the procurement and payment modules own these tables.
      PurchaseOrder,
      PaymentTransaction,
    ]),
  ],
  controllers: [EscrowController],
  providers: [EscrowService],
  exports: [EscrowService],
})
export class EscrowModule {}