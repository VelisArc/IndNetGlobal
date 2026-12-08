import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CrossModuleGraphService } from './services/cross-module-graph.service';
import { SignalSeverity, SignalStatus } from './entities/cross-module-signal.entity';
import {
  CorrelationStatus,
  CorrelationType,
} from './entities/signal-correlation.entity';
import { InsightPriority, InsightStatus } from './entities/cross-module-insight.entity';

function createMockRepo<T = any>() {
  return {
    count: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn((data: Partial<T>) => ({ ...data })),
    save: jest.fn(async (data: any) => ({ id: data.id || 'saved-id', ...data })),
    createQueryBuilder: jest.fn(),
  };
}

describe('CrossModuleGraphService', () => {
  let service: CrossModuleGraphService;
  let signalRepo: ReturnType<typeof createMockRepo>;
  let correlationRepo: ReturnType<typeof createMockRepo>;
  let insightRepo: ReturnType<typeof createMockRepo>;
  let nodeRepo: ReturnType<typeof createMockRepo>;
  let edgeRepo: ReturnType<typeof createMockRepo>;
  let pathRepo: ReturnType<typeof createMockRepo>;

  beforeEach(() => {
    signalRepo = createMockRepo();
    correlationRepo = createMockRepo();
    insightRepo = createMockRepo();
    nodeRepo = createMockRepo();
    edgeRepo = createMockRepo();
    pathRepo = createMockRepo();
    service = new CrossModuleGraphService(
      signalRepo as any,
      correlationRepo as any,
      insightRepo as any,
      nodeRepo as any,
      edgeRepo as any,
      pathRepo as any,
    );
  });

  it('rejects calls missing organizationId', async () => {
    await expect(service.getDashboardStats('')).rejects.toThrow(BadRequestException);
  });

  it('computes aggregated dashboard stats across repositories', async () => {
    signalRepo.count
      .mockResolvedValueOnce(12)
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(2);
    correlationRepo.count
      .mockResolvedValueOnce(8)
      .mockResolvedValueOnce(3);
    insightRepo.count
      .mockResolvedValueOnce(6)
      .mockResolvedValueOnce(4);
    nodeRepo.count.mockResolvedValueOnce(7);
    edgeRepo.count.mockResolvedValueOnce(9);

    const stats = await service.getDashboardStats('org-1');
    expect(stats).toMatchObject({
      totalSignals: 12,
      activeSignals: 5,
      criticalSignals: 2,
      totalCorrelations: 8,
      validatedCorrelations: 3,
      totalInsights: 6,
      actionableInsights: 4,
      knowledgeGraphNodes: 7,
      knowledgeGraphEdges: 9,
    });
    expect(stats.recentActivity).toHaveLength(3);
  });

  it('acknowledges and resolves signals, throwing NotFoundException when missing', async () => {
    signalRepo.findOne.mockResolvedValueOnce(null);
    await expect(service.acknowledgeSignal('org-1', 'sig-missing')).rejects.toThrow(
      NotFoundException,
    );

    const signal = {
      id: 'sig-1',
      organizationId: 'org-1',
      status: SignalStatus.ACTIVE,
      severity: SignalSeverity.HIGH,
    };
    signalRepo.findOne.mockResolvedValue(signal);

    const acked = await service.acknowledgeSignal('org-1', 'sig-1', 'user-1');
    expect(acked.status).toBe(SignalStatus.ACKNOWLEDGED);
    expect(acked.acknowledgedByUserId).toBe('user-1');

    const resolved = await service.resolveSignal('org-1', 'sig-1', 'mitigated');
    expect(resolved.status).toBe(SignalStatus.RESOLVED);
    expect(resolved.resolutionNotes).toBe('mitigated');
  });

  it('correlates entity-matching signals across modules in runBatchCorrelation', async () => {
    const now = new Date();
    const qb = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([
        {
          id: 'sig-a',
          organizationId: 'org-1',
          sourceModule: 'inventory',
          signalType: 'stockout_risk',
          entityId: 'sup-42',
          createdAt: now,
        },
        {
          id: 'sig-b',
          organizationId: 'org-1',
          sourceModule: 'procurement',
          signalType: 'lead_time_spike',
          entityId: 'sup-42',
          createdAt: new Date(now.getTime() + 15 * 60000),
        },
      ]),
    };
    signalRepo.createQueryBuilder.mockReturnValue(qb);
    correlationRepo.findOne.mockResolvedValue(null);

    const created = await service.runBatchCorrelation('org-1', 24);
    expect(created).toHaveLength(1);
    expect(created[0].correlationType).toBe(CorrelationType.ENTITY_BASED);
    expect(created[0].confidenceScore).toBe(0.92);
    expect(created[0].status).toBe(CorrelationStatus.PROPOSED);
  });

  it('generates prioritized insights from correlations', async () => {
    correlationRepo.find.mockResolvedValue([
      {
        id: 'corr-1',
        sourceSignalId: 'sig-a',
        targetSignalId: 'sig-b',
        confidenceScore: 0.88,
        sourceSignal: { sourceModule: 'inventory' },
        targetSignal: { sourceModule: 'procurement' },
      },
    ]);

    const insights = await service.generateInsights('org-1', [], 'user-1');
    expect(insights).toHaveLength(1);
    expect(insights[0].priority).toBe(InsightPriority.HIGH);
    expect(insights[0].status).toBe(InsightStatus.GENERATED);
    expect(insights[0].generatedByUserId).toBe('user-1');
  });

  it('rebuilds knowledge graph nodes & edges and computes centrality', async () => {
    signalRepo.find.mockResolvedValue([
      { id: 'sig-1', sourceModule: 'finance' },
      { id: 'sig-2', sourceModule: 'procurement' },
    ]);
    nodeRepo.findOne.mockResolvedValue(null);
    let nodeCounter = 0;
    nodeRepo.save.mockImplementation(async (n: any) => ({
      ...n,
      id: n.id || `node-${++nodeCounter}`,
    }));
    correlationRepo.find.mockResolvedValue([
      {
        id: 'corr-1',
        confidenceScore: 0.9,
        sourceSignal: { sourceModule: 'finance' },
        targetSignal: { sourceModule: 'procurement' },
      },
    ]);
    edgeRepo.findOne.mockResolvedValue(null);
    nodeRepo.find.mockResolvedValue([
      { id: 'node-1', name: 'finance', nodeType: 'signal' },
      { id: 'node-2', name: 'procurement', nodeType: 'signal' },
    ]);
    edgeRepo.find.mockResolvedValue([
      { id: 'edge-1', sourceNodeId: 'node-1', targetNodeId: 'node-2' },
    ]);

    const rebuilt = await service.rebuildKnowledgeGraph('org-1', 'user-1');
    expect(rebuilt.nodesCreated).toBe(2);
    expect(rebuilt.edgesCreated).toBe(1);
    expect(rebuilt.totalNodes).toBe(2);
  });

  it('finds shortest path via BFS and handles unreachable target nodes', async () => {
    edgeRepo.find.mockResolvedValue([
      {
        id: 'e1',
        sourceNodeId: 'n1',
        targetNodeId: 'n2',
        edgeType: 'correlates_with',
        weight: 0.8,
      },
      {
        id: 'e2',
        sourceNodeId: 'n2',
        targetNodeId: 'n3',
        edgeType: 'triggers',
        weight: 0.7,
      },
    ]);

    const found = await service.findShortestPath('org-1', 'n1', 'n3', 'user-1');
    expect(found.hopCount).toBe(2);
    expect(found.path.map((p: any) => p.nodeId)).toEqual(['n2', 'n3']);
    expect(pathRepo.save).toHaveBeenCalled();

    const unreachable = await service.findShortestPath('org-1', 'n1', 'n99');
    expect(unreachable.hopCount).toBe(0);
    expect((unreachable as any).reachable).toBe(false);
  });

  it('ranks nodes by degree centrality', async () => {
    nodeRepo.find.mockResolvedValue([
      { id: 'n1', name: 'hub', nodeType: 'signal' },
      { id: 'n2', name: 'leaf', nodeType: 'signal' },
      { id: 'n3', name: 'isolated', nodeType: 'signal' },
    ]);
    edgeRepo.find.mockResolvedValue([
      { id: 'e1', sourceNodeId: 'n1', targetNodeId: 'n2' },
      { id: 'e2', sourceNodeId: 'n1', targetNodeId: 'n3' },
    ]);

    const result = await service.computeCentrality('org-1');
    expect(result.nodes[0]).toMatchObject({
      nodeId: 'n1',
      outDegree: 2,
      inDegree: 0,
      totalDegree: 2,
      centralityScore: 1,
    });
  });
});
