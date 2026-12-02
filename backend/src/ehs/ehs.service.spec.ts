import { BadRequestException, ConflictException } from '@nestjs/common';
import { EhsService } from './ehs.service';

function repo() {
  return {
    create: jest.fn((value: any) => ({ ...value, id: value.id || 'generated-id' })),
    save: jest.fn(async (value: any) => value),
    findOne: jest.fn().mockResolvedValue(null),
    find: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
      getOne: jest.fn().mockResolvedValue(null),
    })),
  };
}

function build() {
  const hazardRepo = repo();
  const incidentRepo = repo();
  const actionRepo = repo();
  const inspectionRepo = repo();
  const permitRepo = repo();
  const managerRepo = repo();
  const dataSource = {
    transaction: jest.fn(async (callback: any) => callback({ getRepository: () => managerRepo })),
    getRepository: jest.fn(() => repo()),
  };
  const auditService = { log: jest.fn().mockResolvedValue({}) };
  const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };
  const service = new EhsService(
    hazardRepo as any,
    incidentRepo as any,
    actionRepo as any,
    inspectionRepo as any,
    permitRepo as any,
    dataSource as any,
    auditService as any,
    webhooks as any,
  );
  return {
    service,
    hazardRepo,
    incidentRepo,
    actionRepo,
    inspectionRepo,
    permitRepo,
    managerRepo,
    dataSource,
    auditService,
    webhooks,
  };
}

const user = { id: '11111111-1111-4111-8111-111111111111', organization_id: 'org-1' };
const permitId = '22222222-2222-4222-8222-222222222222';

function permitWindow() {
  return {
    valid_from: new Date(Date.now() - 3_600_000),
    valid_to: new Date(Date.now() + 4 * 3_600_000),
  };
}

describe('EhsService', () => {
  it('blocks a requester from approving their own permit', async () => {
    const { service, permitRepo } = build();
    permitRepo.findOne.mockResolvedValue({
      id: permitId,
      organization_id: 'org-1',
      status: 'requested',
      requested_by: user.id,
      ...permitWindow(),
    });
    await expect(service.approvePermit(user, permitId, {})).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('blocks a second permit of the same type at the same location and window', async () => {
    const { service, permitRepo } = build();
    const window = permitWindow();
    permitRepo.findOne.mockResolvedValue({
      id: permitId,
      organization_id: 'org-1',
      status: 'requested',
      requested_by: 'someone-else',
      permit_type: 'hot_work',
      location: 'Tank farm',
      ...window,
    });
    permitRepo.find.mockResolvedValue([
      {
        id: '33333333-3333-4333-8333-333333333333',
        permit_number: 'PTW-EXISTING',
        permit_type: 'hot_work',
        status: 'approved',
        location: 'Tank farm',
        ...window,
      },
    ]);
    await expect(service.approvePermit(user, permitId, {})).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('requires a valid gas test before activating a hot-work permit', async () => {
    const { service, permitRepo } = build();
    permitRepo.findOne.mockResolvedValue({
      id: permitId,
      organization_id: 'org-1',
      status: 'approved',
      permit_type: 'hot_work',
      location: 'Tank farm',
      gas_test_required: true,
      gas_test_result: null,
      ...permitWindow(),
    });
    await expect(service.activatePermit(user, permitId)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('suspends an active permit when a fresh gas test fails', async () => {
    const { service, permitRepo, webhooks } = build();
    permitRepo.findOne.mockResolvedValue({
      id: permitId,
      organization_id: 'org-1',
      status: 'active',
      permit_type: 'confined_space',
      location: 'Silo 2',
      gas_test_required: true,
      gas_test_result: null,
      ...permitWindow(),
    });
    const result = await service.recordGasTest(user, permitId, {
      oxygen_percent: 17.5,
      lel_percent: 2,
      h2s_ppm: 0,
      co_ppm: 5,
      tested_at: new Date().toISOString(),
    });
    expect(result.verdict.passed).toBe(false);
    expect(result.permit.status).toBe('suspended');
    expect(result.permit.suspension_reason).toContain('Gas test failed');
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'ehs.permit.suspended',
      expect.objectContaining({ permit_id: permitId }),
    );
  });

  it('refuses to close an incident while corrective actions remain open', async () => {
    const { service, incidentRepo, actionRepo } = build();
    incidentRepo.findOne.mockResolvedValue({
      id: 'incident-1',
      organization_id: 'org-1',
      status: 'action_pending',
      investigation_status: 'completed',
      reportable: false,
    });
    actionRepo.count.mockResolvedValue(2);
    await expect(service.closeIncident(user, 'incident-1', {})).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('blocks the completer from verifying their own corrective action', async () => {
    const { service, actionRepo } = build();
    actionRepo.findOne.mockResolvedValue({
      id: 'action-1',
      organization_id: 'org-1',
      status: 'completed',
      completed_by: user.id,
    });
    await expect(
      service.verifyAction(user, 'action-1', { effectiveness_notes: 'verified independently' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('requires residual risk to be reduced before closing a hazard', async () => {
    const { service, hazardRepo } = build();
    hazardRepo.findOne.mockResolvedValue({
      id: 'hazard-1',
      organization_id: 'org-1',
      status: 'mitigating',
      controls: 'Machine guarding installed',
      residual_likelihood: 4,
      residual_severity: 4,
      residual_level: 'high',
    });
    await expect(service.closeHazard(user, 'hazard-1', {})).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('raises a corrective action for every failed inspection item', async () => {
    const { service, inspectionRepo, managerRepo } = build();
    inspectionRepo.findOne.mockResolvedValue({
      id: 'inspection-1',
      organization_id: 'org-1',
      inspection_number: 'INS-1',
      status: 'scheduled',
      area: 'Warehouse A',
      checklist: [],
      summary: '',
    });
    const result = await service.completeInspection(user, 'inspection-1', {
      summary: 'Guarding inspection',
      checklist: [
        { label: 'Machine guards', weight: 3, compliant: false, critical: true },
        { label: 'Walkways clear', weight: 1, compliant: true },
      ],
    });
    expect(result.status).toBe('completed');
    expect(result.score).toBe(25);
    expect(result.findings_count).toBe(1);
    expect(result.critical_findings).toBe(1);
    expect(result.created_actions).toHaveLength(1);
    expect(managerRepo.save).toHaveBeenCalledTimes(2);
  });
});
