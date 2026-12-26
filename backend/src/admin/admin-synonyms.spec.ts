import { BadRequestException } from '@nestjs/common';
import { AdminService } from './admin.service';

describe('platform shared synonyms', () => {
  const actor = { id: 'admin', organization_id: 'platform' };
  function service() {
    const globalSearch = { addSynonym: jest.fn().mockResolvedValue({
      id: 'synonym', term: 'steel', scope: 'industry', industry: 'metals',
    }) };
    const auditService = { log: jest.fn().mockResolvedValue(undefined) };
    const instance = Object.assign(Object.create(AdminService.prototype), { globalSearch, auditService });
    return { instance, globalSearch, auditService };
  }
  it('publishes industry synonyms through the shared search service and audits the action', async () => {
    const { instance, globalSearch, auditService } = service();
    await instance.createSharedSynonym({ term: 'steel', synonyms: ['metal'], scope: 'industry', industry: ' metals ' }, actor);
    expect(globalSearch.addSynonym).toHaveBeenCalledWith('steel', ['metal'], 'industry', 'metals');
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      actor_user_id: actor.id, action: 'search.synonym_upsert', resource_id: 'synonym',
    }));
  });
  it('rejects tenant scope and missing industry before writing', async () => {
    const { instance, globalSearch, auditService } = service();
    await expect(instance.createSharedSynonym({ scope: 'org' }, actor)).rejects.toBeInstanceOf(BadRequestException);
    await expect(instance.createSharedSynonym({ scope: 'industry' }, actor)).rejects.toBeInstanceOf(BadRequestException);
    expect(globalSearch.addSynonym).not.toHaveBeenCalled();
    expect(auditService.log).not.toHaveBeenCalled();
  });
});
