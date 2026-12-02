import { Test, TestingModule } from '@nestjs/testing';
import { AiAgentSwarmService } from './ai-agent-swarm.service';
import { AiAgentSwarmModule } from './ai-agent-swarm.module';

describe('AiAgentSwarmService', () => {
  let service: AiAgentSwarmService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [AiAgentSwarmModule],
    }).compile();

    service = module.get<AiAgentSwarmService>(AiAgentSwarmService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
