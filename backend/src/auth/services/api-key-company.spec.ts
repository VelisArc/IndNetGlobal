import { ForbiddenException } from '@nestjs/common';
import { ApiKeyService } from './api-key.service';
import { invalidateOrganizationKind } from '../guards/personal-access';

describe('API key company eligibility', () => {
  const orgId = 'api-key-company-test';
  const complete = {
    company_name: 'Acme', email: 'business@example.test', phone: '1234567890',
    company_type: 'manufacturer', establishment_nature: 'private', founded_year: 2000,
    employee_count_range: '10-50', revenue_range: 'small', logo_url: '/logo.png',
    latitude: 0, longitude: 0, description: 'Manufacturing',
  };
  let service: any;
  let orgRepo: { findOne: jest.Mock };
  let profileRepo: { findOne: jest.Mock };

  beforeEach(() => {
    invalidateOrganizationKind(orgId);
    orgRepo = { findOne: jest.fn().mockResolvedValue({ id: orgId, type: 'manufacturer', status: 'active' }) };
    profileRepo = { findOne: jest.fn().mockResolvedValue(null) };
    service = Object.create(ApiKeyService.prototype);
    service.orgRepo = orgRepo;
    service.companyProfileRepo = profileRepo;
  });
  afterEach(() => invalidateOrganizationKind(orgId));

  it('rejects incomplete profiles even when the organization has a business type', async () => {
    profileRepo.findOne.mockResolvedValue({ company_name: 'Acme' });
    await expect(service.assertCompanyAccount(orgId)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows complete profiles and legacy companies without a profile', async () => {
    await expect(service.assertCompanyAccount(orgId)).resolves.toBeUndefined();
    invalidateOrganizationKind(orgId);
    profileRepo.findOne.mockResolvedValue(complete);
    await expect(service.assertCompanyAccount(orgId)).resolves.toBeUndefined();
  });

  it('rejects missing organizations and personal accounts', async () => {
    orgRepo.findOne.mockResolvedValue(null);
    await expect(service.assertCompanyAccount(orgId)).rejects.toBeInstanceOf(ForbiddenException);
    orgRepo.findOne.mockResolvedValue({ id: orgId, type: 'personal' });
    await expect(service.assertCompanyAccount(orgId)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.assertCompanyAccount()).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('prevents re-enabling keys after company eligibility is lost', async () => {
    profileRepo.findOne.mockResolvedValue({ company_name: 'Acme' });
    service.getManageableKey = jest.fn();
    await expect(service.setEnabled('workspace', 'key', { organization_id: orgId }, true))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(service.getManageableKey).not.toHaveBeenCalled();
  });
});
