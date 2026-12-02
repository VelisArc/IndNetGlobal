import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  AmlCustomer,
  SarReport,
  ScreeningCase,
  ScreeningHit,
  SanctionsEntry,
} from './entities';
import { AmlController } from './aml.controller';
import { AmlService } from './aml.service';

/** AML customer due diligence, sanctions screening and suspicious activity reports. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      AmlCustomer,
      SanctionsEntry,
      ScreeningCase,
      ScreeningHit,
      SarReport,
    ]),
  ],
  controllers: [AmlController],
  providers: [AmlService],
  exports: [AmlService],
})
export class AmlModule {}