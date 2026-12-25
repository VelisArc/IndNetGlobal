import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FeedbackReport } from './feedback-report.entity';
import { FeedbackEvent } from './feedback-event.entity';
import { FeedbackController } from './feedback.controller';
import { FeedbackService } from './feedback.service';
import { User } from '../iam/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([FeedbackReport, FeedbackEvent, User])],
  controllers: [FeedbackController],
  providers: [FeedbackService],
  exports: [FeedbackService],
})
export class FeedbackModule {}
