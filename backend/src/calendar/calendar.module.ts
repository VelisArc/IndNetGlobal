import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CalendarEvent, CalendarReminder } from './entities/calendar-entities';
import { CalendarService } from './services/calendar.service';
import { CalendarController } from './calendar.controller';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([CalendarEvent, CalendarReminder]),
    AuditModule,
    NotificationsModule,
  ],
  providers: [CalendarService],
  controllers: [CalendarController],
  exports: [CalendarService],
})
export class CalendarModule {}
