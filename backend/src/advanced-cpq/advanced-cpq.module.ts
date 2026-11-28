import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  CPQProduct,
  Quote,
  QuoteLine,
  QuoteVersion,
  QuoteTemplate,
  ApprovalRule,
  PriceBook,
  PriceBookEntry,
  Promotion,
  GuidedSellingFlow,
  QuoteAnalytics,
} from './entities/cpq.entity';
import { CPQService } from './services/cpq.service';
import { CPQController } from './controllers/cpq.controller';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';
import { CatalogModule } from '../catalog/catalog.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CPQProduct,
      Quote,
      QuoteLine,
      QuoteVersion,
      QuoteTemplate,
      ApprovalRule,
      PriceBook,
      PriceBookEntry,
      Promotion,
      GuidedSellingFlow,
      QuoteAnalytics,
    ]),
    AuditModule,
    NotificationsModule,
    AuthModule,
    IamModule,
    CatalogModule,
  ],
  controllers: [CPQController],
  providers: [CPQService],
  exports: [CPQService],
})
export class AdvancedCpqModule {}
