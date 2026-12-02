import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeveloperExperienceController } from './developer-experience.controller';
import { DeveloperExperienceService } from './developer-experience.service';
import { DeveloperProfile } from './entities/developer-profile.entity';
import { DeveloperSdk } from './entities/developer-sdk.entity';
import { DeveloperWebhook } from './entities/developer-webhook.entity';
import { DeveloperIntegration } from './entities/developer-integration.entity';
import { DeveloperEnvironment } from './entities/developer-environment.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DeveloperProfile,
      DeveloperSdk,
      DeveloperWebhook,
      DeveloperIntegration,
      DeveloperEnvironment,
    ]),
  ],
  controllers: [DeveloperExperienceController],
  providers: [DeveloperExperienceService],
  exports: [DeveloperExperienceService],
})
export class DeveloperExperienceModule {}