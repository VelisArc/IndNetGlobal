import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import {
  CollaborationSession,
  CollaborationContribution,
} from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { CollaborativeIntelligenceEngineService } from './services/collaborative-intelligence-engine.service';
import { CollaborativeIntelligenceEngineController } from './controllers/collaborative-intelligence-engine.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CollaborationSession,
      CollaborationContribution,
      Organization,
      User,
    ]),
  ],
  controllers: [CollaborativeIntelligenceEngineController],
  providers: [CollaborativeIntelligenceEngineService],
  exports: [CollaborativeIntelligenceEngineService],
})
export class CollaborativeIntelligenceEngineModule {}
