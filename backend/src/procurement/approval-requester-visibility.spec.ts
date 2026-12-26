import { In } from 'typeorm';
import { User } from '../iam/entities/user.entity';
import { ProcurementService } from './procurement.service';

describe('approval requester visibility', () => {
  it('resolves requester names in one workspace-scoped query', async () => {
    const service: any = Object.create(ProcurementService.prototype);
    service.approvalRepo = { find: jest.fn().mockResolvedValue([
      { id: 'a', requested_by_user_id: 'u' },
      { id: 'b', requested_by_user_id: 'u' },
      { id: 'c', requested_by_user_id: 'other' },
    ]) };
    const users = { find: jest.fn().mockResolvedValue([{ id: 'u', first_name: 'Asha', last_name: 'Shah' }]) };
    service.dataSource = { getRepository: jest.fn().mockReturnValue(users) };
    const result = await service.listApprovals('org', 'pending');
    expect(service.approvalRepo.find).toHaveBeenCalledWith({ where: { organization_id: 'org', status: 'pending' }, order: { created_at: 'DESC' } });
    expect(service.dataSource.getRepository).toHaveBeenCalledWith(User);
    expect(users.find).toHaveBeenCalledWith({ where: { organization_id: 'org', id: In(['u', 'other']) }, select: { id: true, first_name: true, last_name: true } });
    expect(result.map((item: any) => item.requested_by_name)).toEqual(['Asha Shah', 'Asha Shah', undefined]);
  });

  it('skips the user lookup when no requester was recorded', async () => {
    const service: any = Object.create(ProcurementService.prototype);
    service.approvalRepo = { find: jest.fn().mockResolvedValue([{ id: 'a' }]) };
    service.dataSource = { getRepository: jest.fn() };
    expect(await service.listApprovals('org')).toEqual([{ id: 'a' }]);
    expect(service.dataSource.getRepository).not.toHaveBeenCalled();
  });
});
