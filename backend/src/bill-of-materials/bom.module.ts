import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  BomHeader,
  BomLine,
  KitDefinition,
  AssemblyOrder,
  ComponentConsumption,
  BomEvent,
} from './entities';
import { BomController } from './bom.controller';
import { BomService } from './services/bom.service';

/** Multi-level BOMs, kit definitions, assembly orders and yield tracking. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      BomHeader,
      BomLine,
      KitDefinition,
      AssemblyOrder,
      ComponentConsumption,
      BomEvent,
    ]),
  ],
  controllers: [BomController],
  providers: [BomService],
  exports: [BomService],
})
export class BomModule {}
