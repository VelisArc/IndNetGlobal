import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiAgentSwarmController } from './ai-agent-swarm.controller';
import { AiAgentSwarmService } from './ai-agent-swarm.service';
import { AgentSwarm } from './entities/agent-swarm.entity';
import { SwarmAgent } from './entities/swarm-agent.entity';
import { SwarmTask } from './entities/swarm-task.entity';
import { SwarmExecution } from './entities/swarm-execution.entity';
import { SwarmConsensus } from './entities/swarm-consensus.entity';
import { SwarmMessage } from './entities/swarm-message.entity';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AgentSwarm,
      SwarmAgent,
      SwarmTask,
      SwarmExecution,
      SwarmConsensus,
      SwarmMessage,
    ]),
    AuditModule,
  ],
  controllers: [AiAgentSwarmController],
  providers: [AiAgentSwarmService],
  exports: [AiAgentSwarmService],
})
export class AiAgentSwarmModule {}
