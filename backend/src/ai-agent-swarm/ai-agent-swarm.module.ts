import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { AiAgentSwarmService } from './ai-agent-swarm.service';
import { AiAgentSwarmController } from './ai-agent-swarm.controller';
import { AiSwarmController } from './controllers/ai-swarm.controller';
import { AgentRegistryService } from './services/agent-registry.service';
import { SwarmOrchestratorService } from './services/swarm-orchestrator.service';
import { TopologyManagerService } from './services/topology-manager.service';
import { ConsensusEngineService } from './services/consensus-engine.service';
import { TaskRouterService } from './services/task-router.service';
import { AgentExecutorProcessor } from './processors/agent-executor.processor';
import { SwarmCoordinatorProcessor } from './processors/swarm-coordinator.processor';
import { ConsensusProcessor } from './processors/consensus.processor';
import { Agent } from './entities/agent.entity';
import { Swarm } from './entities/swarm.entity';
import { Topology } from './entities/topology.entity';
import { AgentTask } from './entities/agent-task.entity';
import { SwarmExecution } from './entities/swarm-execution.entity';
import { ConsensusRound } from './entities/consensus-round.entity';
import { AgentMessage } from './entities/agent-message.entity';
import { AgentMemory } from './entities/agent-memory.entity';
import { AgentSkill } from './entities/agent-skill.entity';
import { AgentSwarm } from './entities/agent-swarm.entity';
import { SwarmAgent, SwarmAgentEntity } from './entities/swarm-agent.entity';
import { SwarmTask } from './entities/swarm-task.entity';
import { SwarmConsensus } from './entities/swarm-consensus.entity';
import { SwarmMessage } from './entities/swarm-message.entity';
import { SwarmEntity } from './entities/swarm.entity';
import { SwarmCommunicationEntity } from './entities/swarm-communication.entity';
import { SwarmMemoryEntity } from './entities/swarm-memory.entity';
import { SwarmTopologyEntity } from './entities/swarm-topology.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Agent,
      Swarm,
      Topology,
      AgentTask,
      SwarmExecution,
      ConsensusRound,
      AgentMessage,
      AgentMemory,
      AgentSkill,
      AgentSwarm,
      SwarmAgent,
      SwarmAgentEntity,
      SwarmTask,
      SwarmConsensus,
      SwarmMessage,
      SwarmEntity,
      SwarmCommunicationEntity,
      SwarmMemoryEntity,
      SwarmTopologyEntity,
      Organization,
      User,
    ]),
    BullModule.registerQueue(
      { name: 'agent-execution' },
      { name: 'swarm-coordination' },
      { name: 'consensus' },
      { name: 'message-passing' },
      { name: 'memory-management' },
      { name: 'skill-training' },
    ),
  ],
  providers: [
    AiAgentSwarmService,
    AgentRegistryService,
    SwarmOrchestratorService,
    TopologyManagerService,
    ConsensusEngineService,
    TaskRouterService,
    AgentExecutorProcessor,
    SwarmCoordinatorProcessor,
    ConsensusProcessor,
  ],
  controllers: [AiAgentSwarmController, AiSwarmController],
  exports: [
    AiAgentSwarmService,
    AgentRegistryService,
    SwarmOrchestratorService,
    TopologyManagerService,
    ConsensusEngineService,
    TaskRouterService,
  ],
})
export class AIAgentSwarmModule {}