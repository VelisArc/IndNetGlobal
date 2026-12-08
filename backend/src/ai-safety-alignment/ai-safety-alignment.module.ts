import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { SafetyPolicy, SafetyViolation } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { AiSafetyAlignmentService } from './services/ai-safety-alignment.service';
import { AiSafetyAlignmentController } from './controllers/ai-safety-alignment.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SafetyPolicy,
      SafetyViolation,
      Organization,
      User,
    ]),
  ],
  controllers: [AiSafetyAlignmentController],
  providers: [AiSafetyAlignmentService],
  exports: [AiSafetyAlignmentService],
})
export class AiSafetyAlignmentModule {}
