import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentController } from './payment.controller';
import { PaymentGatewayController } from './payment-gateway.controller';
import { PaymentService } from './payment.service';
import { PaymentGatewayService } from './payment-gateway.service';
import { Invoice, PaymentTransaction, PaymentTerm } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { AuditModule } from '../audit/audit.module';

@Global()
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      Invoice,
      PaymentTransaction,
      PaymentTerm,
      Organization,
    ]),
  ],
  controllers: [PaymentController, PaymentGatewayController],
  providers: [PaymentService, PaymentGatewayService],
  exports: [PaymentService, PaymentGatewayService],
})
export class PaymentModule {}
