import { BadRequestException } from '@nestjs/common';
import { ConflictMineralsService } from './conflict-minerals.service';

describe('ConflictMineralsService', () => {
  const makeService = () => {
    const reports: any[] = [];
    const repo = {
      create: jest.fn((data) => ({ id: '11111111-1111-4111-8111-111111111111', version: 1, ...data })),
      save: jest.fn(async (entity) => {
        const idx = reports.findIndex((r) => r.id === entity.id);
        if (idx >= 0) reports[idx] = entity;
        else reports.push(entity);
        return entity;
      }),
      findOne: jest.fn(async ({ where }: any) =>
        reports.find(
          (r) => r.id === where.id && r.organization_id === where.organization_id,
        ) || null,
      ),
      find: jest.fn(async ({ where }: any) =>
        reports.filter((r) => r.organization_id === where.organization_id),
      ),
    };
    const audit = { log: jest.fn(async () => {}) };
    const webhooks = { dispatchEvent: jest.fn(async () => {}) };
    const decisions = { createDecision: jest.fn(async () => ({ id: 'dec-cm-1' })) };
    const service = new ConflictMineralsService(
      repo as any,
      audit as any,
      webhooks as any,
      decisions as any,
    );
    return { service, webhooks, decisions };
  };

  it('computes 3TG risk metrics, exports CMRT 6.4, and escalates high-risk filing to DecisionRegister', async () => {
    const { service, decisions, webhooks } = makeService();
    const actor = { id: 'user-1', organization_id: 'org-1' };

    const report = await service.create(actor, {
      report_year: 2026,
      rtin: 'RTIN-2026-01',
      products_in_scope: 12,
    });

    await service.addSurvey('org-1', report.id, actor, {
      supplier_name: 'Supplier Alpha',
      mineral: 'gold',
      responded: false,
    });
    await service.addSmelter('org-1', report.id, actor, {
      smelter_name: 'NonConformant Refinery',
      mineral: 'gold',
      country: 'CountryX',
      conformant: false,
      rmap_audited: false,
    });

    const filed = await service.transition('org-1', report.id, actor, 'filed');
    expect(filed.risk_level).toBe('critical');
    expect(filed.risk_score).toBe(100);
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'conflict_minerals.report_filed',
      expect.objectContaining({ report_id: report.id }),
    );
    expect(decisions.createDecision).toHaveBeenCalledWith(
      expect.objectContaining({ organization_id: 'org-1' }),
      expect.objectContaining({
        reference: `CMRT-${report.id.slice(0, 32)}`,
        impact: 'critical',
      }),
    );

    const cmrt = await service.exportCmrt('org-1', report.id);
    expect(cmrt.schema).toBe('RMI-CMRT-6.4');
    expect(cmrt.by_mineral.gold.smelters).toBe(1);
    expect(cmrt.by_mineral.gold.conformant).toBe(0);
  });

  it('blocks filing a report with zero supplier surveys', async () => {
    const { service } = makeService();
    const actor = { id: 'user-1', organization_id: 'org-1' };
    const report = await service.create(actor, { report_year: 2026 });
    await expect(
      service.transition('org-1', report.id, actor, 'filed'),
    ).rejects.toThrow(BadRequestException);
  });
});
