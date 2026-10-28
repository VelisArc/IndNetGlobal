import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PlatformFeatureFlag } from './entities/platform-feature-flag.entity';
import { PlatformFlagsService } from './platform-flags.service';
import { FeatureFlagGuard } from './feature-flag.guard';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([PlatformFeatureFlag])],
  providers: [PlatformFlagsService, FeatureFlagGuard],
  exports: [PlatformFlagsService, FeatureFlagGuard],
})
export class PlatformFlagsModule {}
