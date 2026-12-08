import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RedTeamCampaign } from './entities/red-team-campaign.entity';
import { RedTeamAttack } from './entities/red-team-attack.entity';
import { RedTeamFinding } from './entities/red-team-finding.entity';
import { SafetyBaseline } from './entities/safety-baseline.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AiRedTeamingService } from './services/ai-red-teaming.service';
import { AiRedTeamingController } from './controllers/ai-red-teaming.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      RedTeamCampaign,
      RedTeamAttack,
      RedTeamFinding,
      SafetyBaseline,
      Organization,
      User,
    ]),
    AuditModule,
  ],
  controllers: [AiRedTeamingController],
  providers: [AiRedTeamingService],
  exports: [AiRedTeamingService, TypeOrmModule],
})
export class AiRedTeamingModule {}
