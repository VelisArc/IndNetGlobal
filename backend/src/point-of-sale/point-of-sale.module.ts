import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { PointOfSaleService } from './point-of-sale.service';
import { PointOfSaleController } from './point-of-sale.controller';
import { PosTerminal } from './entities/pos-terminal.entity';
import { PosTransaction } from './entities/pos-transaction.entity';
import { PosTransactionLine } from './entities/pos-transaction-line.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    TypeOrmModule.forFeature([
      PosTerminal,
      PosTransaction,
      PosTransactionLine,
      Organization,
      User,
    ]),
    AuditModule,
    NotificationsModule,
  ],
  providers: [PointOfSaleService],
  controllers: [PointOfSaleController],
  exports: [PointOfSaleService],
})
export class PointOfSaleModule {}
