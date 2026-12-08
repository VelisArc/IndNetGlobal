jest.mock(
  '@nestjs/bullmq',
  () => ({
    InjectQueue: () => () => undefined,
    BullModule: { registerQueue: () => ({}) },
  }),
  { virtual: true },
);
jest.mock('bullmq', () => ({ Queue: class {} }), { virtual: true });

import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AiSwarmController } from './controllers/ai-swarm.controller';

describe('AiSwarmController', () => {
  let controller: AiSwarmController;
  let agentRegistry: Record<string, jest.Mock>;
  let swarmOrchestrator: Record<string, jest.Mock>;
  let topologyManager: Record<string, jest.Mock>;
  let consensusEngine: Record<string, jest.Mock>;
  let taskRepo: { createQueryBuilder: jest.Mock; findOne: jest.Mock };

  beforeEach(() => {
    agentRegistry = {
      getAgents: jest.fn().mockResolvedValue([]),
      getAgent: jest.fn(),
      createAgent: jest.fn().mockResolvedValue({ id: 'a1' }),
      updateAgent: jest.fn().mockResolvedValue({ id: 'a1' }),
      deleteAgent: jest.fn().mockResolvedValue(undefined),
      deployAgent: jest.fn().mockResolvedValue({ id: 'a1', status: 'active' }),
      undeployAgent: jest.fn().mockResolvedValue({ id: 'a1', status: 'idle' }),
      getTemplates: jest.fn().mockReturnValue([{ name: 'Analyzer' }]),
      getSkills: jest.fn().mockResolvedValue([]),
      createSkill: jest.fn().mockResolvedValue({ id: 's1' }),
    };
    swarmOrchestrator = {
      getSwarms: jest.fn().mockResolvedValue([]),
      getSwarm: jest.fn(),
      createSwarm: jest.fn().mockResolvedValue({ id: 'sw1' }),
      updateSwarm: jest.fn().mockResolvedValue({ id: 'sw1' }),
      deleteSwarm: jest.fn().mockResolvedValue(undefined),
      executeSwarm: jest.fn().mockResolvedValue({ executionId: 'ex1' }),
      getExecutions: jest.fn().mockResolvedValue([]),
      getExecution: jest.fn(),
      pauseExecution: jest.fn().mockResolvedValue(undefined),
      resumeExecution: jest.fn().mockResolvedValue(undefined),
      cancelExecution: jest.fn().mockResolvedValue(undefined),
    };
    topologyManager = {
      getTopologies: jest.fn().mockResolvedValue([]),
      recommendTopology: jest.fn().mockResolvedValue([{ id: 'mesh' }]),
      getTopology: jest.fn(),
      createTopology: jest.fn().mockResolvedValue({ id: 'top1' }),
      updateTopology: jest.fn().mockResolvedValue({ id: 'top1' }),
      deleteTopology: jest.fn().mockResolvedValue(undefined),
      validateTopology: jest.fn().mockResolvedValue({ valid: true }),
    };
    consensusEngine = {
      getActiveRounds: jest.fn().mockResolvedValue([]),
      getRounds: jest.fn().mockResolvedValue([]),
      getRound: jest.fn(),
    };
    taskRepo = {
      createQueryBuilder: jest.fn(),
      findOne: jest.fn(),
    };

    controller = new AiSwarmController(
      agentRegistry as any,
      swarmOrchestrator as any,
      topologyManager as any,
      consensusEngine as any,
      taskRepo as any,
    );
  });

  it('requires tenant/organization context', async () => {
    await expect(controller.getAgents('')).rejects.toThrow(BadRequestException);
    await controller.getAgents('', 'tenant-fallback', 'worker', 'idle', 'true');
    expect(agentRegistry.getAgents).toHaveBeenCalledWith('tenant-fallback', {
      type: 'worker',
      status: 'idle',
      isTemplate: true,
    });
  });

  it('delegates agent lifecycle, swarm execution, and topology validation', async () => {
    await controller.deployAgent('a1');
    expect(agentRegistry.deployAgent).toHaveBeenCalledWith('a1');

    const createdSwarm = await controller.createSwarm('org-1', {
      name: 'Supply Risk Swarm',
      topologyId: 'top-1',
      agentIds: ['a1', 'a2'],
    });
    expect(createdSwarm).toEqual({ id: 'sw1' });
    expect(swarmOrchestrator.createSwarm).toHaveBeenCalledWith({
      name: 'Supply Risk Swarm',
      topologyId: 'top-1',
      agentIds: ['a1', 'a2'],
      tenantId: 'org-1',
    });

    await controller.executeSwarm('sw1', { input: { topic: 'risk' } });
    expect(swarmOrchestrator.executeSwarm).toHaveBeenCalledWith('sw1', {
      topic: 'risk',
    });

    await expect(controller.pauseExecution('ex1')).resolves.toEqual({
      status: 'paused',
      executionId: 'ex1',
    });
    await expect(
      controller.validateTopology('top1', { agentIds: ['a1'] }),
    ).resolves.toEqual({ valid: true });
  });

  it('throws NotFoundException when agents, swarms, executions, or consensus rounds do not exist', async () => {
    agentRegistry.getAgent.mockResolvedValue(null);
    swarmOrchestrator.getSwarm.mockResolvedValue(null);
    swarmOrchestrator.getExecution.mockResolvedValue(null);
    consensusEngine.getRound.mockResolvedValue(null);

    await expect(controller.getAgent('missing')).rejects.toThrow(NotFoundException);
    await expect(controller.getSwarm('missing')).rejects.toThrow(NotFoundException);
    await expect(controller.getExecution('missing')).rejects.toThrow(NotFoundException);
    await expect(controller.getConsensusRound('missing')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('scopes task queries and single task lookups to the caller organization', async () => {
    const qb = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([{ taskId: 't1' }]),
    };
    taskRepo.createQueryBuilder.mockReturnValue(qb);

    const tasks = await controller.getTasks('org-1', 'a1', 'sw1', 'pending', 'analyze');
    expect(tasks).toEqual([{ taskId: 't1' }]);
    expect(qb.where).toHaveBeenCalledWith('t.tenantId = :tenantId', {
      tenantId: 'org-1',
    });

    taskRepo.findOne.mockResolvedValue(null);
    await expect(controller.getTask('org-1', 't-missing')).rejects.toThrow(
      NotFoundException,
    );
  });
});
