import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AiAgentSession, AgentMessage } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { MultimodalAiAgentsService } from './services/multimodal-ai-agents.service';
import { MultimodalAiAgentsController } from './controllers/multimodal-ai-agents.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AiAgentSession,
      AgentMessage,
      Organization,
      User,
    ]),
  ],
  controllers: [MultimodalAiAgentsController],
  providers: [MultimodalAiAgentsService],
  exports: [MultimodalAiAgentsService],
})
export class MultimodalAiAgentsModule {}
