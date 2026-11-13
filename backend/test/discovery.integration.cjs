const assert = require('node:assert/strict');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { IamService } = require('../dist/iam/iam.service');
const { Organization } = require('../dist/iam/entities/organization.entity');
const { CompanyProfile } = require('../dist/public-profile/entities/company-profile.entity');

(async () => {
  const { db, close } = await openIsolatedDatabase({ prefix: 'discovery_test' });
  try {
    const organizations = db.getRepository(Organization);
    await organizations.save([
      { name: 'Beta', type: 'Supplier', country: 'India', city: 'Mumbai', state: 'Maharashtra', verification_status: 'verified', email: 'private@example.test', tax_id: 'PRIVATE' },
      { name: 'Alpha', type: 'Supplier', country: 'India', city: 'Mumbai', state: 'Maharashtra', verification_status: 'verified' },
      { name: 'Gamma', type: 'Buyer', country: 'Kenya', city: 'Nairobi', verification_status: 'unverified' },
      { name: 'Hidden', type: 'Personal', country: 'Hiddenland' },
      { name: 'Blocked', type: 'Supplier', country: 'Blockedland', status: 'blocked' },
      { name: 'Inactive', type: 'Supplier', country: 'Inactiveland', is_active: false },
    ]);
    const service = new IamService(undefined, organizations, undefined, undefined, undefined, undefined, db.getRepository(CompanyProfile));
    const first = await service.findOrganizationDirectory({ country: 'India', city: 'mumb', state: 'maha', verified: true, sort: 'name' }, 1, 1);
    const next = await service.findOrganizationDirectory({ country: 'India', city: 'mumb', verified: true, sort: 'name' }, 2, 1);
    assert.equal(first.total, 2); assert.equal(first.organizations[0].name, 'Alpha'); assert.equal(next.organizations[0].name, 'Beta');
    assert.equal('email' in next.organizations[0], false); assert.equal('tax_id' in next.organizations[0], false);
    assert.deepEqual((await service.organizationDirectoryFilters()).countries, ['India', 'Kenya']);
    const unverified = await service.findOrganizationDirectory({ verified: false });
    assert.equal(unverified.total, 1); assert.equal(unverified.organizations[0].name, 'Gamma');
    console.log('PASS discovery: nonempty filters, deterministic pagination, global country options, hidden companies and private field projection');
  } finally { await close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
