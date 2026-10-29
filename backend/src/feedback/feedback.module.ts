import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FeedbackReport } from './feedback-report.entity';
import { FeedbackController } from './feedback.controller';
import { FeedbackService } from './feedback.service';
import { User } from '../iam/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([FeedbackReport, User])],
  controllers: [FeedbackController],
  providers: [FeedbackService],
  exports: [FeedbackService],
})
export class FeedbackModule {}
