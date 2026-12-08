import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { PrivacyPolicy, PrivacyApplication } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { PrivacyEnhancingTechService } from './services/privacy-enhancing-tech.service';
import { PrivacyEnhancingTechController } from './controllers/privacy-enhancing-tech.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PrivacyPolicy,
      PrivacyApplication,
      Organization,
      User,
    ]),
  ],
  controllers: [PrivacyEnhancingTechController],
  providers: [PrivacyEnhancingTechService],
  exports: [PrivacyEnhancingTechService],
})
export class PrivacyEnhancingTechModule {}
