import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  OperationTask,
  OperationTaskEvent,
} from './entities/operation-task.entity';
import { OperationsController } from './operations.controller';
import { OperationsService } from './operations.service';
import { OperationsReminderService } from './operations-reminder.service';

@Module({
  imports: [TypeOrmModule.forFeature([OperationTask, OperationTaskEvent])],
  controllers: [OperationsController],
  providers: [OperationsService, OperationsReminderService],
  exports: [OperationsService],
})
export class OperationsModule {}
