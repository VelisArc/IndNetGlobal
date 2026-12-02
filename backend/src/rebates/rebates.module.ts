import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { RebatesController } from './rebates.controller';
import { RebatesService } from './rebates.service';
import { RebateAgreement, RebateClaim } from './entities/rebate-agreement.entity';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    TypeOrmModule.forFeature([RebateAgreement, RebateClaim]),
    AuditModule,
  ],
  controllers: [RebatesController],
  providers: [RebatesService],
  exports: [RebatesService],
})
export class RebatesModule {}
