import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StripeConnectAccount, StripePayout, StripeMarketplaceTransaction } from './entities/stripe-entities';
import { StripeConnectService } from './services/stripe-connect.service';
import { StripeConnectController } from './stripe-connect.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([StripeConnectAccount, StripePayout, StripeMarketplaceTransaction]),
    AuditModule,
  ],
  providers: [StripeConnectService],
  controllers: [StripeConnectController],
  exports: [StripeConnectService],
})
export class StripeConnectModule {}
