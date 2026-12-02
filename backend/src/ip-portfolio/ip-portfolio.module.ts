import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  IPAgreement,
  IPAsset,
  IPDocument,
  IPEvent,
  MaintenanceFee,
} from './entities';
import { IPPortfolioController } from './ip-portfolio.controller';
import { IPPortfolioService } from './ip-portfolio.service';

/** IP docket, maintenance fees, documents, licences and the event timeline. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      IPAsset,
      MaintenanceFee,
      IPDocument,
      IPAgreement,
      IPEvent,
    ]),
  ],
  controllers: [IPPortfolioController],
  providers: [IPPortfolioService],
  exports: [IPPortfolioService],
})
export class IPPortfolioModule {}
