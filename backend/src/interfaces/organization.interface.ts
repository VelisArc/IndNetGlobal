import { Organization } from '../iam/entities/organization.entity';
import { CompanyProfile } from '../public-profile/entities/company-profile.entity';

export interface OrganizationWithProfile extends Organization {
  company_profile?: CompanyProfile;
}
