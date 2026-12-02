import { PimService, PimActor } from './pim.service';

const actor: PimActor = { id: '11111111-1111-4111-8111-111111111111', organization_id: 'org-1' };
const productId = '22222222-2222-4222-8222-222222222222';
const channelId = '33333333-3333-4333-8333-333333333333';

function queryBuilder(result: any = []) {
  const qb: any = {
    where: jest.fn(() => qb),
    andWhere: jest.fn(() => qb),
    orderBy: jest.fn(() => qb),
    take: jest.fn(() => qb),
    getMany: jest.fn(async () => result),
    getOne: jest.fn(async () => (Array.isArray(result) ? result[0] : result)),
    getRawOne: jest.fn(async () => ({ total: '0' })),
    getCount: jest.fn(async () => 0),
  };
  return qb;
}

function repo(overrides: Record<string, any> = {}) {
  return {
    create: jest.fn((value: any) => ({ ...value })),
    save: jest.fn(async (value: any) => ({ id: 'saved-id', ...value })),
    find: jest.fn(async () => []),
    findOne: jest.fn(async () => null),
    count: jest.fn(async () => 0),
    createQueryBuilder: jest.fn(() => queryBuilder()),
    ...overrides,
  };
}

describe('PimService', () => {
  let attributes: ReturnType<typeof repo>;
  let products: ReturnType<typeof repo>;
  let channels: ReturnType<typeof repo>;
  let translations: ReturnType<typeof repo>;
  let runs: ReturnType<typeof repo>;
  let changes: ReturnType<typeof repo>;
  let audit: { log: jest.Mock };
  let service: PimService;

  beforeEach(() => {
    attributes = repo();
    products = repo();
    channels = repo();
    translations = repo();
    runs = repo();
    changes = repo();
    audit = { log: jest.fn(async () => ({})) };
    const manager = {
      getRepository: jest.fn((entity: any) => {
        if (entity.name === 'PimProductRecord') return products;
        if (entity.name === 'PimChangeLog') return changes;
        if (entity.name === 'PimSyndicationRun') return runs;
        return attributes;
      }),
    };
    const dataSource = { transaction: jest.fn(async (cb: any) => cb(manager)) } as any;
    service = new PimService(
      attributes as any,
      products as any,
      channels as any,
      translations as any,
      runs as any,
      changes as any,
      audit as any,
      dataSource,
      undefined,
    );
  });

  it('creates an org-scoped draft product and scores completeness', async () => {
    translations.find.mockResolvedValue([{ locale: 'en' }] as any);
    const created = await service.createProduct(actor, {
      sku: 'BRG-001',
      title: 'Precision bearing',
      description: 'Steel bearing',
      brand: 'Acme',
      category_code: 'BEARINGS',
      media_count: 1,
    });
    expect(created.organization_id).toBe(actor.organization_id);
    expect(created.status).toBe('draft');
    expect(created.completeness_score).toBe(100);
    expect(created.quality_grade).toBe('A');
  });

  it('rejects an invalid product state transition', async () => {
    products.findOne.mockResolvedValue({
      id: productId,
      organization_id: actor.organization_id,
      status: 'archived',
    });
    await expect(
      service.transitionProduct(actor, productId, 'published' as any),
    ).rejects.toThrow('Cannot change PIM product from archived to published');
  });

  it('blocks approval below the completeness gate', async () => {
    products.findOne.mockResolvedValue({
      id: productId,
      organization_id: actor.organization_id,
      status: 'in_review',
      attributes: {},
      completeness_score: 40,
    });
    translations.find.mockResolvedValue([{ locale: 'en' }] as any);
    await expect(
      service.transitionProduct(actor, productId, 'approved' as any),
    ).rejects.toThrow('below the 80% approval gate');
  });

  it('generates syndication payloads and records validation failures', async () => {
    channels.findOne.mockResolvedValue({
      id: channelId,
      organization_id: actor.organization_id,
      status: 'active',
      locale: 'en',
      field_mapping: { title: 'name' },
      required_attributes: ['material'],
    } as any);
    products.createQueryBuilder.mockImplementation(() =>
      queryBuilder([
        {
          id: productId,
          sku: 'BRG-001',
          title: 'Bearing',
          description: '',
          status: 'approved',
          attributes: { material: 'steel' },
          base_price: 10,
          currency: 'INR',
        },
        {
          id: '44444444-4444-4444-8444-444444444444',
          sku: 'BRG-002',
          title: 'Bearing 2',
          description: '',
          status: 'approved',
          attributes: {},
          base_price: 10,
          currency: 'INR',
        },
      ]),
    );
    const run = await service.syndicate(actor, channelId, []);
    expect(run.product_count).toBe(2);
    expect(run.succeeded_count).toBe(1);
    expect(run.failed_count).toBe(1);
    expect(run.status).toBe('completed');
    expect(run.payloads[0].payload).toEqual({ name: 'Bearing' });
    expect(run.errors[0].missing).toEqual(['material']);
  });

  it('records a before/after change log on product updates', async () => {
    const product = {
      id: productId,
      organization_id: actor.organization_id,
      status: 'draft',
      title: 'Old title',
      description: '',
      brand: '',
      category_code: '',
      notes: '',
      attributes: {},
      base_price: 0,
      media_count: 0,
      currency: 'INR',
      completeness_score: 50,
    };
    products.findOne.mockResolvedValue(product);
    await service.updateProduct(actor, productId, { title: 'New title' });
    expect(changes.save).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'product.updated',
        field: 'title',
        old_value: '"Old title"',
        new_value: '"New title"',
      }),
    );
  });
});
