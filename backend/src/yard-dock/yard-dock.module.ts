import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  DockAppointment,
  DockDoor,
  DetentionEvent,
  YardCheckIn,
  YardMove,
  YardSpot,
} from './entities';
import { YardDockController } from './yard-dock.controller';
import { YardDockService } from './yard-dock.service';

/** Yard & dock scheduling: doors, appointments, check-ins, spots, moves, detention. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      DockDoor,
      DockAppointment,
      YardSpot,
      YardCheckIn,
      YardMove,
      DetentionEvent,
    ]),
  ],
  controllers: [YardDockController],
  providers: [YardDockService],
  exports: [YardDockService],
})
export class YardDockModule {}