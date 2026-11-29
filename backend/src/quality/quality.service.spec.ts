import { BadRequestException, ConflictException } from '@nestjs/common';
import { QualityService } from './quality.service';

describe('QualityService', () => {
  const actor = {
    id: 'user-1',
    organization_id: 'org-1',
    first_name: 'Asha',
    last_name: 'Patel',
  };

  const makeRepo = () => ({
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((v) => ({ id: '11111111-1111-4111-8111-111111111111', ...v })),
    save: jest.fn(async (v) => ({ id: v.id || '11111111-1111-4111-8111-111111111111', ...v })),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    })),
  });

  it('records an IQC inspection, auto-opens an NCR on rejection, and emits webhooks', async () => {
    const inspectionRepo = makeRepo();
    const ncrRepo = makeRepo();
    const audit = { log: jest.fn().mockResolvedValue({}) };
    const operations = { create: jest.fn().mockResolvedValue({}) };
    const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };

    const service = new QualityService(
      inspectionRepo as any,
      ncrRepo as any,
      audit as any,
      operations as any,
      webhooks as any,
    );

    const res = await service.recordInspection(actor, {
      sku: 'STL-304-PIPE',
      item_name: 'SS 304 Seamless Pipe',
      supplier_name: 'Apex Alloys',
      sample_size: 20,
      defects_found: 4,
      disposition: 'rejected',
      auto_create_ncr: true,
      checklist: [
        {
          parameter: 'Outer Diameter',
          specification: '50.0 ± 0.2 mm',
          measured: '50.6 mm',
          passed: false,
        },
      ],
    });

    expect(res.inspection.disposition).toBe('rejected');
    expect(res.ncr).toBeTruthy();
    expect(ncrRepo.save).toHaveBeenCalledTimes(1);
    expect(operations.create).toHaveBeenCalledTimes(1);
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'quality.inspection_recorded',
      expect.objectContaining({ sku: 'STL-304-PIPE', disposition: 'rejected' }),
    );
  });

  it('rejects invalid defect count > sample_size', async () => {
    const service = new QualityService(
      makeRepo() as any,
      makeRepo() as any,
      { log: jest.fn() } as any,
    );

    await expect(
      service.recordInspection(actor, {
        sku: 'SKU-1',
        item_name: 'Bolt M12',
        sample_size: 5,
        defects_found: 6,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('enforces valid NCR CAPA lifecycle transitions and prevents reopening closed NCRs', async () => {
    const ncrRepo = makeRepo();
    const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };
    ncrRepo.findOne.mockResolvedValue({
      id: 'ncr-1',
      organization_id: 'org-1',
      ncr_number: 'NCR-20261129-1001',
      title: 'Dimensional tolerance failure',
      status: 'open',
      severity: 'critical',
      version: 1,
    });

    const service = new QualityService(
      makeRepo() as any,
      ncrRepo as any,
      { log: jest.fn().mockResolvedValue({}) } as any,
      undefined,
      webhooks as any,
    );

    const closed = await service.updateNcr(actor, 'ncr-1', {
      status: 'closed',
      root_cause_analysis: 'Worn CNC collet',
      corrective_action: 'Replaced collet and recalibrated',
    });

    expect(closed.status).toBe('closed');
    expect(closed.closed_at).toBeInstanceOf(Date);
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'quality.ncr_closed',
      expect.objectContaining({ ncr_number: 'NCR-20261129-1001' }),
    );

    ncrRepo.findOne.mockResolvedValue(closed);
    await expect(
      service.updateNcr(actor, 'ncr-1', { status: 'open' }),
    ).rejects.toThrow(ConflictException);
  });
});
