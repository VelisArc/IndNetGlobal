require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { BadRequestException, NotFoundException } = require('@nestjs/common');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { ProcurementService } = require('../dist/procurement/procurement.service');
const { Blueprint } = require('../dist/procurement/entities/blueprint.entity');
const { BlueprintItem } = require('../dist/procurement/entities/blueprint-item.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'bomedit' });
  try {
    const org = randomUUID(), other = randomUUID();
    const blueprints = db.getRepository(Blueprint);
    const bp = await blueprints.save({ organization_id: org, name: 'Assembly' });
    const foreign = await blueprints.save({ organization_id: other, name: 'Other assembly' });
    const service = Object.create(ProcurementService.prototype);
    service.dataSource = db;
    service.blueprintRepo = blueprints;
    service.blueprintItemRepo = db.getRepository(BlueprintItem);
    service.audit = async () => {};
    const item = await service.addBomItem(org, bp.id, { component_name: 'Steel', quantity: 2, target_cost: 12.34 });
    const otherItem = await service.addBomItem(other, foreign.id, { component_name: 'Other', quantity: 1 });
    await assert.rejects(service.createBlueprint(org, { id: foreign.id, name: 'Injected' }), BadRequestException);
    await assert.rejects(service.updateBlueprint(org, foreign.id, { name: 'Injected' }), NotFoundException);
    await assert.rejects(service.updateBlueprint(org, bp.id, { estimated_cost: -1 }), BadRequestException);
    const updatedBlueprint = await service.updateBlueprint(org, bp.id, { estimated_cost: 24.68 });
    assert.equal(Number(updatedBlueprint.estimated_cost), 24.68);
    const edited = await service.updateBomItem(org, item.id, { quantity: 3, target_cost: 15.25 });
    assert.equal(edited.id, item.id);
    assert.equal(edited.quantity, 3);
    assert.equal(Number(edited.target_cost), 15.25);
    await assert.rejects(service.updateBomItem(org, otherItem.id, { quantity: 9 }), NotFoundException);
    await assert.rejects(service.addBomItem(org, bp.id, { id: otherItem.id, component_name: 'Injected', quantity: 1 }), BadRequestException);
    assert.equal((await service.getBomItem(other, otherItem.id)).quantity, 1);
    assert.equal((await blueprints.findOneBy({ id: foreign.id })).name, 'Other assembly');
    console.log('PASS BOM item editing: persistence, precision and tenant isolation');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
