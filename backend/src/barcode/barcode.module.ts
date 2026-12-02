import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { BarcodeLabel } from './entities/barcode-label.entity';
import { BarcodeController } from './barcode.controller';
import { BarcodeService } from './barcode.service';

/**
 * Printable label generation and verified scan decoding for products, lots,
 * serials, orders and shipments. Payloads are tenant-bound and checksummed.
 */
@Module({
  imports: [AuditModule, TypeOrmModule.forFeature([BarcodeLabel])],
  controllers: [BarcodeController],
  providers: [BarcodeService],
  exports: [BarcodeService],
})
export class BarcodeModule {}
