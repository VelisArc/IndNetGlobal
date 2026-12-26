import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ProcurementService } from './procurement.service';

describe('BOM item editing', () => {
  let service: any;
  let item: any;
  let repo: any;
  beforeEach(() => {
    item = { id: 'item', blueprint_id: 'bp', blueprint: { organization_id: 'org' }, quantity: 2, supplier_matches: [{ id: 'match' }] };
    repo = {
      findOne: jest.fn(async () => item),
      update: jest.fn(async (_id, patch) => { Object.assign(item, patch); }),
    };
    service = Object.create(ProcurementService.prototype);
    service.blueprintItemRepo = repo;
    service.audit = jest.fn(async () => undefined);
  });

  it('updates allowed fields without replacing supplier matches', async () => {
    const result = await service.updateBomItem('org', 'item', { quantity: 3, target_cost: 12.34, component_name: ' Steel ' }, 'actor');
    expect(repo.update).toHaveBeenCalledWith('item', { quantity: 3, target_cost: 12.34, component_name: 'Steel' });
    expect(result.supplier_matches).toEqual([{ id: 'match' }]);
    expect(service.audit).toHaveBeenCalledWith('org', 'actor', 'bom_item.update', 'bom_item', 'item', expect.any(Object));
  });

  it('rejects a foreign workspace before writing', async () => {
    await expect(service.updateBomItem('other', 'item', { quantity: 1 })).rejects.toBeInstanceOf(NotFoundException);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it.each([{ quantity: 0 }, { quantity: 1.5 }, { target_cost: -1 }, { target_cost: 1.234 }, { blueprint_id: 'other' }, { component_name: '' }])
    ('rejects invalid or protected fields %j', async patch => {
      await expect(service.updateBomItem('org', 'item', patch)).rejects.toBeInstanceOf(BadRequestException);
      expect(repo.update).not.toHaveBeenCalled();
    });

  it('rejects injected identifiers when creating an item', async () => {
    service.assertOwnership = jest.fn(async () => undefined);
    repo.create = jest.fn();
    await expect(service.addBomItem('org', 'bp', { id: 'foreign', component_name: 'Steel', quantity: 1 }))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('does not attach a parent from a different blueprint', async () => {
    service.assertOwnership = jest.fn(async () => undefined);
    repo.findOne.mockResolvedValue(null);
    repo.create = jest.fn();
    await expect(service.addBomItem('org', 'bp', {
      component_name: 'Steel', quantity: 1, parent_item_id: '11111111-1111-4111-8111-111111111111',
    })).rejects.toBeInstanceOf(NotFoundException);
    expect(repo.findOne).toHaveBeenCalledWith({ where: { id: '11111111-1111-4111-8111-111111111111', blueprint_id: 'bp' } });
    expect(repo.create).not.toHaveBeenCalled();
  });
});
