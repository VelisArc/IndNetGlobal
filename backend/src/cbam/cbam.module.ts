import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { CbamReport } from './entities/cbam-report.entity';
import { CbamController } from './cbam.controller';
import { CbamService } from './cbam.service';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([CbamReport]),
  ],
  controllers: [CbamController],
  providers: [CbamService],
  exports: [CbamService],
})
export class CbamModule {}
