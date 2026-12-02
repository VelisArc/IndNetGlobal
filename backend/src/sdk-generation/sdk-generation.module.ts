import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SdkGenerationController } from './controllers/sdk-generation.controller';
import { SdkGenerationController as SdkGenerationJobsController } from './sdk-generation.controller';
import { SdkGenerationService } from './sdk-generation.service';
import { GeneratedSdk } from './entities/generated-sdk.entity';
import { SdkTemplate } from './entities/sdk-template.entity';
import { SdkGenerationConfig } from './entities/sdk-generation-config.entity';
import { SdkGenerationJob } from './entities/sdk-generation-job.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      GeneratedSdk,
      SdkTemplate,
      SdkGenerationConfig,
      SdkGenerationJob,
    ]),
  ],
  controllers: [SdkGenerationController, SdkGenerationJobsController],
  providers: [SdkGenerationService],
  exports: [SdkGenerationService],
})
export class SdkGenerationModule {}
