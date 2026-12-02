import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  JointVenture,
  JointVentureContribution,
  JointVentureDistribution,
  JointVentureEvent,
  JointVenturePartner,
} from './entities';
import { JointVentureController } from './joint-venture.controller';
import { JointVentureService } from './joint-venture.service';

/** Joint venture formation, governance, equity method and distributions. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      JointVenture,
      JointVenturePartner,
      JointVentureContribution,
      JointVentureDistribution,
      JointVentureEvent,
    ]),
  ],
  controllers: [JointVentureController],
  providers: [JointVentureService],
  exports: [JointVentureService],
})
export class JointVentureModule {}