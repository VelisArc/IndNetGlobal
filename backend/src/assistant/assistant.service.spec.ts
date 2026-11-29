import { AssistantService } from './assistant.service';

describe('AssistantService copilot and reorder simulator', () => {
  const createMockDs = (overrides: Record<string, any> = {}) => {
    const emptyQb: any = {
      innerJoin: () => emptyQb,
      leftJoin: () => emptyQb,
      select: () => emptyQb,
      addSelect: () => emptyQb,
      where: () => emptyQb,
      andWhere: () => emptyQb,
      groupBy: () => emptyQb,
      orderBy: () => emptyQb,
      take: () => emptyQb,
      getCount: async () => 0,
      getRawOne: async () => ({ v: 0, c: 0 }),
      getRawMany: async () => [],
      getMany: async () => overrides.qbMany ?? [],
    };
    return {
      createQueryBuilder: () => emptyQb,
      getRepository: (entity: any) => {
        const name = entity?.name || '';
        if (overrides[name]) return overrides[name];
        return {
          createQueryBuilder: () => emptyQb,
          find: async () => overrides[`${name}Find`] ?? [],
        };
      },
    } as any;
  };

  it('answers quality NCR queries using live NCR records and COPQ', async () => {
    const ds = createMockDs({
      QualityNcrFind: [
        {
          id: 'ncr-1',
          ncr_number: 'NCR-20261129-001',
          title: 'Dimensional tolerance failure',
          supplier_name: 'Apex Precision',
          sku: 'ALU-6061',
          severity: 'critical',
          status: 'open',
          cost_of_poor_quality: 15000,
        },
        {
          id: 'ncr-2',
          ncr_number: 'NCR-20261129-002',
          title: 'Closed issue',
          severity: 'minor',
          status: 'closed',
          cost_of_poor_quality: 5000,
        },
      ],
    });
    const service = new AssistantService(ds);
    const reply = await service.askCopilot('org-1', 'Show open quality NCRs');
    expect(reply.intent).toBe('quality_ncr');
    expect(reply.highlights[0]).toEqual({ label: 'Open NCRs', value: '1' });
    expect(reply.highlights[1]).toEqual({ label: 'Critical NCRs', value: '1' });
    expect(reply.records).toHaveLength(1);
    expect(reply.records[0].route).toBe('/workspace/quality');
  });

  it('answers rate contract queries with remaining spend ceiling', async () => {
    const ds = createMockDs({
      RateContractFind: [
        {
          id: 'rc-1',
          contract_number: 'RC-001',
          title: 'Annual Steel Supply',
          supplier_name: 'Bharat Metals',
          status: 'active',
          currency: 'INR',
          end_date: '2027-03-31',
          committed_amount: 500000,
          consumed_amount: 120000,
        },
      ],
    });
    const service = new AssistantService(ds);
    const reply = await service.askCopilot('org-1', 'Check active rate contracts');
    expect(reply.intent).toBe('rate_contracts');
    expect(reply.highlights[0].value).toBe('1');
    expect(reply.records[0].route).toBe('/workspace/contracts');
  });

  it('simulates reorder quantities and respects budget cap', async () => {
    const ds = createMockDs({
      qbMany: [
        {
          id: 'item-1',
          sku: 'SKU-A',
          name: 'Bearing 6204',
          quantity_available: 0,
          reorder_point: 10,
          average_cost: 100,
          unit_cost: 100,
          status: 'out_of_stock',
        },
        {
          id: 'item-2',
          sku: 'SKU-B',
          name: 'Servo Shaft',
          quantity_available: 5,
          reorder_point: 10,
          average_cost: 200,
          unit_cost: 200,
          status: 'low_stock',
        },
      ],
    });
    const service = new AssistantService(ds);
    const sim = await service.simulateReorder('org-1', {
      budget_cap: 2500,
      safety_multiplier: 2,
    });
    expect(sim.total_candidates).toBe(2);
    expect(sim.included_count).toBe(1);
    expect(sim.funded_estimated_cost).toBe(2000);
    expect(sim.total_estimated_cost).toBe(5000);
    expect(sim.items[0].included).toBe(true);
    expect(sim.items[1].included).toBe(false);
  });
});
