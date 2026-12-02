import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';

import { AiAgentMarketplaceService } from './ai-agent-marketplace.service';
import { AiAgentMarketplaceController } from './ai-agent-marketplace.controller';
import { AiAgentTemplate } from './entities/ai-agent-template.entity';
import { AiAgentVersion } from './entities/ai-agent-version.entity';
import { AiAgentReview } from './entities/ai-agent-review.entity';
import { AiAgentInstallation } from './entities/ai-agent-installation.entity';
import { AiAgentExecution } from './entities/ai-agent-execution.entity';
import { AiAgentConfiguration } from './entities/ai-agent-configuration.entity';

import { AuthModule } from '../auth/auth.module';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { UtilsModule } from '../utils/utils.module';
// NOTE: VectorSearchModule is intentionally not imported here. The vector-search
// subsystem still carries unresolved type mismatches on its own entities, and
// pulling it into this module's compilation unit reintroduced those errors into
// a module that is otherwise clean. The marketplace does not call into it.

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AiAgentTemplate,
      AiAgentVersion,
      AiAgentReview,
      AiAgentInstallation,
      AiAgentExecution,
      AiAgentConfiguration,
      Organization,
      User,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    HttpModule,
    forwardRef(() => AuthModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
    forwardRef(() => UtilsModule),
  ],
  controllers: [AiAgentMarketplaceController],
  providers: [AiAgentMarketplaceService],
  exports: [AiAgentMarketplaceService],
})
export class AiAgentMarketplaceModule {}