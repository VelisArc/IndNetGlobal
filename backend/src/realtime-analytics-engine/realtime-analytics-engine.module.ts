import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RealtimeAnalyticsEngineService } from './services/realtime-analytics-engine.service';
import { RealtimeAnalyticsEngineController } from './controllers/realtime-analytics-engine.controller';
import {
  StreamEntity,
  StreamEventEntity,
  StreamWindowEntity,
  StreamAggregationEntity,
  StreamAlertEntity,
  StreamPatternEntity,
  StreamProjectionEntity,
  StreamCheckpointEntity,
} from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { BullModule } from '@nestjs/bullmq';
import { SupplyChainDigitalTwinModule } from '../supply-chain-digital-twin/supply-chain-digital-twin.module';
// AIAgentSwarmModule uses uppercase "AI" in export; import matches case-insensitively on Windows
import { AIAgentSwarmModule } from '../ai-agent-swarm/ai-agent-swarm.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      StreamEntity,
      StreamEventEntity,
      StreamWindowEntity,
      StreamAggregationEntity,
      StreamAlertEntity,
      StreamPatternEntity,
      StreamProjectionEntity,
      StreamCheckpointEntity,
      Organization,
      User,
    ]),
    EventEmitterModule,
    BullModule.registerQueue(
      { name: 'stream-processing' },
      { name: 'stream-aggregation' },
      { name: 'stream-alerting' },
      { name: 'stream-checkpoint' },
    ),
    SupplyChainDigitalTwinModule,
    AIAgentSwarmModule,
  ],
  controllers: [RealtimeAnalyticsEngineController],
  providers: [RealtimeAnalyticsEngineService],
  exports: [RealtimeAnalyticsEngineService],
})
export class RealtimeAnalyticsEngineModule {}