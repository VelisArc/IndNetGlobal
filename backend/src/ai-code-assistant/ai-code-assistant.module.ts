import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import {
  AiCodeAssistantSession,
  AiCodeAssistantSnippet,
} from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { AiCodeAssistantService } from './services/ai-code-assistant.service';
import { AiCodeAssistantController } from './controllers/ai-code-assistant.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AiCodeAssistantSession,
      AiCodeAssistantSnippet,
      Organization,
      User,
    ]),
  ],
  controllers: [AiCodeAssistantController],
  providers: [AiCodeAssistantService],
  exports: [AiCodeAssistantService],
})
export class AiCodeAssistantModule {}
