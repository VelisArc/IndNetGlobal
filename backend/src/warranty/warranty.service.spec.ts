import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { WarrantyService } from './warranty.service';

describe('WarrantyService', () => {
  const actor = {
    id: 'user-1',
    organization_id: 'org-1',
    role: 'owner',
    first_name: 'Asha',
    last_name: 'Patel',
  };

  const makeRepo = () => ({
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn((v) => ({ id: 'row-1', ...v })),
    save: jest.fn(async (v) => ({ id: v.id || 'row-1', ...v })),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
      getCount: jest.fn().mockResolvedValue(0),
    })),
  });

  const buildService = () => {
    const planRepo = makeRepo();
    const registrationRepo = makeRepo();
    const ticketRepo = makeRepo();
    const userRepo = makeRepo();
    const audit = { log: jest.fn().mockResolvedValue({}) };
    const operations = { create: jest.fn().mockResolvedValue({ id: 'task-1' }) };
    const webhooks = { dispatchEvent: jest.fn().mockResolvedValue(undefined) };
    return {
      service: new WarrantyService(
        planRepo as any,
        registrationRepo as any,
        ticketRepo as any,
        userRepo as any,
        audit as any,
        operations as any,
        webhooks as any,
      ),
      planRepo,
      registrationRepo,
      ticketRepo,
      audit,
      webhooks,
    };
  };

  it('registers a warranty with a computed end date', async () => {
    const { service, registrationRepo, audit, webhooks } = buildService();
    const saved = await service.registerWarranty(actor, {
      product_name: 'CNC spindle unit',
      customer_name: 'Rajat Engineering',
      sold_date: '2026-01-15',
      serial_number: 'SN-77',
      coverage_months: 12,
    });
    expect(saved.warranty_end_date).toEqual(new Date('2027-01-14T00:00:00Z'));
    expect(registrationRepo.save).toHaveBeenCalledTimes(1);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'warranty.registered' }),
    );
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'warranty.registered',
      expect.objectContaining({ serial_number: 'SN-77' }),
    );
  });

  it('rejects future sale dates', async () => {
    const { service } = buildService();
    await expect(
      service.registerWarranty(actor, {
        product_name: 'unit',
        customer_name: 'customer',
        sold_date: '2099-01-01',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('resolving a ticket requires resolution notes', async () => {
    const { service, ticketRepo } = buildService();
    ticketRepo.findOne.mockResolvedValue({
      id: 'tk-1',
      organization_id: 'org-1',
      ticket_number: 'ST-2026-00001',
      status: 'in_progress',
      priority: 'normal',
    });
    await expect(
      service.transitionTicket(actor, 'tk-1', { status: 'resolved' }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.transitionTicket(actor, 'tk-1', { status: 'closed' }),
    ).rejects.toThrow(ConflictException);
  });

  it('escalates critical tickets into the Operations Center', async () => {
    const { service, ticketRepo, webhooks } = buildService();
    const created = await service.createTicket(actor, {
      title: 'Spindle failure on site',
      priority: 'critical',
      description: 'Line stopped',
    });
    expect(created.operations_task_id).toBe('task-1');
    expect(webhooks.dispatchEvent).toHaveBeenCalledWith(
      'org-1',
      'warranty.ticket_created',
      expect.objectContaining({ priority: 'critical' }),
    );
    expect(ticketRepo.save).toHaveBeenCalled();
  });

  it('tenant-isolates registrations', async () => {
    const { service, registrationRepo } = buildService();
    registrationRepo.findOne.mockResolvedValue({
      id: 'reg-1',
      organization_id: 'other-org',
      status: 'active',
    });
    await expect(service.voidRegistration(actor, 'reg-1', 'duplicate')).rejects.toThrow(
      NotFoundException,
    );
  });
});