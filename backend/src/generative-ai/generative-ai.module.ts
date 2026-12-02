import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GenerativeAiService } from './generative-ai.service';
import { GenerativeAiController } from './generative-ai.controller';
import { AiTemplate } from './entities/ai-template.entity';
import { AiGeneration } from './entities/ai-generation.entity';
import { AiPromptChain, AiPromptStep, AiChainExecution } from './entities/ai-prompt-chain.entity';
import { AiModel, AiModelCredentials } from './entities/ai-model.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AiTemplate,
      AiGeneration,
      AiPromptChain,
      AiPromptStep,
      AiChainExecution,
      AiModel,
      AiModelCredentials,
      Organization,
      User,
    ]),
  ],
  controllers: [GenerativeAiController],
  providers: [GenerativeAiService],
  exports: [GenerativeAiService],
})
export class GenerativeAiModule {}