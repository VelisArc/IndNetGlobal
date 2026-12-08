import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import {
  SiSkillInventory,
  SiGig,
  SiGigApplication,
  SiCareerPath,
} from './entities';
import { SkillsIntelligenceService } from './skills-intelligence.service';
import { SkillsIntelligenceController } from './skills-intelligence.controller';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([SiSkillInventory, SiGig, SiGigApplication, SiCareerPath]),
    AuditModule,
    AuthModule,
  ],
  controllers: [SkillsIntelligenceController],
  providers: [SkillsIntelligenceService],
  exports: [SkillsIntelligenceService],
})
export class SkillsIntelligenceModule {}
