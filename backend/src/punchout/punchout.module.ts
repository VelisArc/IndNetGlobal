import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  PunchoutBasketItem,
  PunchoutEndpoint,
  PunchoutEvent,
  PunchoutReturn,
  PunchoutSession,
} from './entities';
import { PunchoutController } from './punchout.controller';
import { PunchoutService } from './punchout.service';

/**
 * Punchout / e-procurement: buyer endpoints, catalogue session lifetime,
 * basket capture and protocol-accurate return payloads (OCI + cXML).
 */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      PunchoutEndpoint,
      PunchoutSession,
      PunchoutBasketItem,
      PunchoutReturn,
      PunchoutEvent,
    ]),
  ],
  controllers: [PunchoutController],
  providers: [PunchoutService],
  exports: [PunchoutService],
})
export class PunchoutModule {}