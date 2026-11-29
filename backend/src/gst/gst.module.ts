import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { Invoice } from '../payment/entities';
import { GstEInvoice, GstEwayBill, GstTaxProfile, GstTdsTcsEntry } from './entities/gst.entity';
import { HsnSacCode } from './entities/hsn-master.entity';
import { GstController } from './gst.controller';
import { GstService } from './gst.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      GstTaxProfile,
      GstEInvoice,
      GstEwayBill,
      GstTdsTcsEntry,
      HsnSacCode,
      Invoice,
    ]),
  ],
  controllers: [GstController],
  providers: [GstService],
  exports: [GstService],
})
export class GstModule {}