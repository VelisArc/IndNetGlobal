import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  OperationTask,
  OperationTaskEvent,
} from './entities/operation-task.entity';
import { OperationsController } from './operations.controller';
import { OperationsService } from './operations.service';
import { OperationsReminderService } from './operations-reminder.service';
import { OperationSchedule, OperationScheduleEvent } from './entities/operation-schedule.entity';
import { OperationScheduleController } from './operation-schedule.controller';
import { OperationScheduleService } from './operation-schedule.service';
import { OperationScheduleWorker } from './operation-schedule.worker';

@Module({
  imports: [TypeOrmModule.forFeature([OperationTask, OperationTaskEvent, OperationSchedule, OperationScheduleEvent])],
  controllers: [OperationsController, OperationScheduleController],
  providers: [OperationsService, OperationsReminderService, OperationScheduleService, OperationScheduleWorker],
  exports: [OperationsService],
})
export class OperationsModule {}
