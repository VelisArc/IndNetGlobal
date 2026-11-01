import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { User } from '../iam/entities/user.entity';
import { MarketplaceOrder } from '../marketplace/entities/marketplace-order.entity';
import { DisputeController } from './dispute.controller';
import { DisputeService } from './dispute.service';
import { Dispute } from './entities/dispute.entity';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([Dispute, MarketplaceOrder, User]),
  ],
  controllers: [DisputeController],
  providers: [DisputeService],
  exports: [DisputeService],
})
export class DisputeModule {}
