import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { ProductPassport } from './entities/product-passport.entity';
import { PassportLifecycleEvent } from './entities/passport-lifecycle-event.entity';
import { DigitalProductPassportController } from './digital-product-passport.controller';
import { DigitalProductPassportService } from './digital-product-passport.service';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([ProductPassport, PassportLifecycleEvent]),
  ],
  controllers: [DigitalProductPassportController],
  providers: [DigitalProductPassportService],
  exports: [DigitalProductPassportService],
})
export class DigitalProductPassportModule {}
