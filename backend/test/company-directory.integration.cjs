require('reflect-metadata');
const assert = require('node:assert/strict');
const { openIsolatedDatabase } = require('./support/isolated-database.cjs');
const { IamService } = require('../dist/iam/iam.service');
const { Organization } = require('../dist/iam/entities/organization.entity');
const {
  CompanyProfile,
} = require('../dist/public-profile/entities/company-profile.entity');
const {
  CompanyCertification,
} = require('../dist/public-profile/entities/company-certification.entity');
(async () => {
  const { db, close } = await openIsolatedDatabase({
    prefix: 'directory_test',
  });
  try {
    const orgs = db.getRepository(Organization),
      profiles = db.getRepository(CompanyProfile);
    const a = await orgs.save({
      name: 'Alpha Tools',
      type: 'Manufacturer',
      status: 'active',
      country: 'India',
      state: 'Maharashtra',
      city: 'Pune',
      verification_status: 'verified',
      email: 'private@example.com',
      tax_id: 'private-tax',
    });
    const b = await orgs.save({
      name: 'Beta Trade',
      type: 'Distributor',
      status: 'active',
      country: 'India',
      city: 'Delhi',
    });
    await orgs.save({
      name: 'Hidden Person',
      type: 'personal',
      status: 'personal',
    });
    await orgs.save({
      name: 'Blocked Company',
      type: 'Manufacturer',
      status: 'blocked',
    });
    const p = await profiles.save({
      org_id: a.id,
      company_name: a.name,
      email: 'private@example.com',
      phone: '123456',
      company_type: 'Manufacturer',
      establishment_nature: 'Factory',
      founded_year: 2005,
      employee_count_range: '50-200',
      revenue_range: '1-10_cr',
      logo_url: '/logo.png',
      latitude: 18,
      longitude: 73,
      description: 'Tools',
      rating: 4.5,
      total_reviews: 2,
      status: 'active',
      offers_logistics: true,
    });
    await db
      .getRepository(CompanyCertification)
      .save({
        company_id: p.id,
        certification_type: 'iso_9001',
        certification_number: 'PRIVATE',
        issuing_body: 'Body',
        issued_date: '2020-01-01',
        expiry_date: '2099-01-01',
      });
    const service = new IamService(
      null,
      orgs,
      null,
      null,
      null,
      null,
      profiles,
    );
    let result = await service.findOrganizationDirectory({}, 1, 1);
    assert.equal(result.total, 2);
    assert.equal(result.totalPages, 2);
    assert.equal(result.organizations[0].id, a.id);
    const item = result.organizations[0];
    assert.equal(item.email, undefined);
    assert.equal(item.tax_id, undefined);
    assert.equal(item.business.email, undefined);
    const filtered = {
      country: 'India',
      city: 'pune',
      state: 'maharashtra',
      type: 'Manufacturer',
      verification: 'verified',
      min_rating: 4,
      founded_before: 2010,
      employees: '50-200',
      revenue: '1-10_cr',
      offers_logistics: 'true',
      certification: 'iso_9001',
      sort: 'rating',
    };
    assert.equal((await service.findOrganizationDirectory(filtered)).total, 1);
    assert.equal(
      (await service.findOrganizationDirectory({ ...filtered, city: 'Mumbai' }))
        .total,
      0,
    );
    assert.equal(
      (await service.findOrganizationDirectory({ certification: 'iso_14001' }))
        .total,
      0,
    );
    assert.equal(
      (await service.findOrganizationDirectory({ q: 'Alpha' })).organizations[0]
        .id,
      a.id,
    );
    assert.equal(
      (await service.findOrganizationDirectory({ sort: 'newest' }, 2, 1))
        .organizations.length,
      1,
    );
    await profiles.update(p.id, { is_active: false });
    assert.equal(
      (await service.findOrganizationDirectory({ q: 'Alpha' })).total,
      0,
    );
    assert.equal(
      (await service.findOrganizationDirectory({ q: 'Beta' })).organizations[0]
        .id,
      b.id,
    );
    console.log(
      'PASS company discovery: combined filters, pagination, deterministic sorting, visibility and private-data exclusion',
    );
  } finally {
    await close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
