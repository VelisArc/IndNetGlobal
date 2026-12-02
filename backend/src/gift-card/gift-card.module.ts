import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  GiftCard,
  GiftCardProgram,
  GiftCardTransaction,
} from './entities';
import { GiftCardController } from './gift-card.controller';
import { GiftCardService } from './gift-card.service';

/** Stored-value gift card and voucher programmes with an append-only ledger. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([GiftCardProgram, GiftCard, GiftCardTransaction]),
  ],
  controllers: [GiftCardController],
  providers: [GiftCardService],
  exports: [GiftCardService],
})
export class GiftCardModule {}