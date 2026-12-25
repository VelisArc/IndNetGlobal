import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Brackets } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { CompanyProfile } from './entities/company-profile.entity';
import { CompanyAddress } from './entities/company-address.entity';
import { CompanyContact } from './entities/company-contact.entity';
import { CompanyCertification } from './entities/company-certification.entity';
import { CompanyDocument } from './entities/company-document.entity';
import { Review } from './entities/review.entity';
import { VerificationCase } from './entities/verification-case.entity';
import { SupplierProfile } from './entities/supplier-profile.entity';
import { ProductSpecialization } from './entities/product-specialization.entity';
import { Capability } from './entities/capability.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { CompanyLogoAsset } from './entities/company-logo-asset.entity';
import { MarketplaceOrder } from '../marketplace/entities/marketplace-order.entity';
import { Quote } from '../procurement/entities/quote.entity';
import { QuoteRequest } from '../procurement/entities/quote-request.entity';
import { invalidateOrganizationKind } from '../auth/guards/personal-access';
import {
  getMissingCompanyProfileFields,
  isCompanyProfileComplete,
  REQUIRED_COMPANY_PROFILE_FIELDS,
} from './company-profile-completeness';

import {
  CreateCompanyProfileDto,
  UpdateCompanyProfileDto,
  AddAddressDto,
  AddContactDto,
  AddCertificationDto,
  UploadDocumentDto,
  SubmitVerificationDto,
  SubmitReviewDto,
  SearchSuppliersDto,
} from './dto/index';
import { pickDefined } from '../utils/validation.util';

export interface CompanyProfileWithRelations extends CompanyProfile {
  addresses: CompanyAddress[];
  contacts: CompanyContact[];
  certifications: CompanyCertification[];
  documents: CompanyDocument[];
  reviews: Review[];
}

export type PublicEntityKind = 'company' | 'personal';

/**
 * Normalised partner identity: companies keep their organisation profile,
 * personal accounts resolve to the person that owns the account.
 */
export interface PublicOrgIdentity {
  org_id: string;
  kind: PublicEntityKind;
  name: string;
  avatar_url: string | null;
  headline: string | null;
  department: string | null;
  city: string | null;
  country: string | null;
  verification_status: string;
  member_since: Date | null;
  is_verified: boolean;
  user: Record<string, any> | null;
}

@Injectable()
export class PublicProfileService {
  private readonly logger = new Logger(PublicProfileService.name);

  constructor(
    @InjectRepository(CompanyProfile)
    private readonly profileRepo: Repository<CompanyProfile>,
    @InjectRepository(CompanyAddress)
    private readonly addressRepo: Repository<CompanyAddress>,
    @InjectRepository(CompanyContact)
    private readonly contactRepo: Repository<CompanyContact>,
    @InjectRepository(CompanyCertification)
    private readonly certRepo: Repository<CompanyCertification>,
    @InjectRepository(CompanyDocument)
    private readonly docRepo: Repository<CompanyDocument>,
    @InjectRepository(Review) private readonly reviewRepo: Repository<Review>,
    @InjectRepository(VerificationCase)
    private readonly verificationRepo: Repository<VerificationCase>,
    @InjectRepository(SupplierProfile)
    private readonly supplierProfileRepo: Repository<SupplierProfile>,
    @InjectRepository(ProductSpecialization)
    private readonly specRepo: Repository<ProductSpecialization>,
    @InjectRepository(Capability)
    private readonly capabilityRepo: Repository<Capability>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(CompanyLogoAsset)
    private readonly companyLogoRepo: Repository<CompanyLogoAsset>,
    @InjectRepository(MarketplaceOrder)
    private readonly marketplaceOrderRepo: Repository<MarketplaceOrder>,
    @InjectRepository(Quote)
    private readonly quoteRepo: Repository<Quote>,
    private readonly auditService: AuditService,
  ) {}

  /**
   * A company is only registered once every mandatory identity detail exists.
   * The profile used to be created from a single save (often an empty form),
   * which unlocked company modules with no usable business information.
   */
  private assertCompanyProfileComplete(
    profile: Partial<CompanyProfile>,
    options: { requireLogisticsAnswer?: boolean } = {},
  ): void {
    const problems = getMissingCompanyProfileFields(profile);

    if (
      options.requireLogisticsAnswer &&
      typeof (profile as Record<string, unknown>).offers_logistics !== 'boolean'
    ) {
      problems.push('Logistics services (select Yes or No)');
    }

    const email = typeof profile.email === 'string' ? profile.email.trim() : '';
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      problems.push('A valid business email');
    }

    const phoneDigits =
      typeof profile.phone === 'string' ? profile.phone.replace(/\D/g, '') : '';
    if (phoneDigits && (phoneDigits.length < 7 || phoneDigits.length > 15)) {
      problems.push('A valid business phone number');
    }

    const foundedYear = profile.founded_year as unknown;
    if (
      foundedYear !== null &&
      foundedYear !== undefined &&
      foundedYear !== ''
    ) {
      const year = Number(foundedYear);
      const currentYear = new Date().getFullYear();
      if (!Number.isFinite(year) || year < 1800 || year > currentYear) {
        problems.push(`Founded year between 1800 and ${currentYear}`);
      }
    }

    const latitude = profile.latitude as unknown;
    if (latitude !== null && latitude !== undefined && latitude !== '') {
      const value = Number(latitude);
      if (!Number.isFinite(value) || value < -90 || value > 90) {
        problems.push('Latitude between -90 and 90');
      }
    }

    const longitude = profile.longitude as unknown;
    if (longitude !== null && longitude !== undefined && longitude !== '') {
      const value = Number(longitude);
      if (!Number.isFinite(value) || value < -180 || value > 180) {
        problems.push('Longitude between -180 and 180');
      }
    }

    const description =
      typeof profile.description === 'string' ? profile.description.trim() : '';
    if (description && description.length < 10) {
      problems.push('Company description (at least 10 characters)');
    }

    if (problems.length) {
      throw new BadRequestException(
        `Complete all required company details before registering: ${problems.join(', ')}.`,
      );
    }
  }

  async saveCompanyLogo(
    orgId: string,
    file: { buffer: Buffer; mimetype: string },
  ) {
    if (!file?.buffer?.length)
      throw new BadRequestException('Uploaded logo is empty');
    const logoUrl = `/api/v1/public/organizations/${orgId}/logo`;
    const asset = await this.companyLogoRepo.findOne({
      where: { organization_id: orgId },
    });
    await this.companyLogoRepo.save(
      this.companyLogoRepo.create({
        ...(asset || {}),
        organization_id: orgId,
        logo_data: file.buffer.toString('base64'),
        mime_type: file.mimetype,
      }),
    );

    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (profile) {
      profile.logo_url = logoUrl;
      const saved = await this.profileRepo.save(profile);
      await this.syncOrganizationIdentity(orgId, saved);
    } else {
      await this.orgRepo.update(orgId, { logo_url: logoUrl });
    }
    return { logo_url: logoUrl };
  }

  async getCompanyLogo(orgId: string) {
    const asset = await this.companyLogoRepo
      .createQueryBuilder('asset')
      .addSelect('asset.logo_data')
      .where('asset.organization_id = :orgId', { orgId })
      .getOne();
    if (!asset) return null;
    return {
      buffer: Buffer.from(asset.logo_data, 'base64'),
      mimeType: asset.mime_type,
    };
  }

  // ============================================================
  // Company Profile CRUD
  // ============================================================

  async createProfile(
    orgId: string,
    data: CreateCompanyProfileDto,
    actorId?: string,
  ): Promise<CompanyProfile> {
    const existing = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (existing)
      throw new ConflictException(
        'Company profile already exists for this organization',
      );

    // The create endpoint accepts an upsert payload (`@Body() body: any`), so
    // strip every server-owned field before persisting. Without this a caller
    // could self-assign a verified badge, rating, review count or premium plan.
    const safeData = this.sanitizeCompanyProfileUpdate(data);
    const companyName =
      typeof safeData.company_name === 'string'
        ? safeData.company_name.trim()
        : '';
    if (!companyName) {
      throw new BadRequestException('Company name is required');
    }

    // The company is registered only when the complete business identity is
    // present. A bare save must never unlock company access again.
    this.assertCompanyProfileComplete(
      { ...safeData, company_name: companyName } as Partial<CompanyProfile>,
      { requireLogisticsAnswer: true },
    );

    // Enforce free tier associated companies limit (max 1 branch)
    if (
      safeData.associated_companies &&
      safeData.associated_companies.length > 1
    ) {
      throw new BadRequestException(
        'Free tier is limited to 1 associated branch location. Upgrade to Premium for unlimited locations.',
      );
    }

    const profile = this.profileRepo.create({
      ...safeData,
      company_name: companyName,
      org_id: orgId,
      status: (((safeData as any).status as string) || 'draft') as any,
      verification_status: 'unverified',
      is_verified: false,
      trust_score: 0,
      rating: 0,
      total_reviews: 0,
      is_premium: false,
      is_active: true,
    } as any);
    const saved = (await this.profileRepo.save(
      profile,
    )) as unknown as CompanyProfile;

    await this.syncOrganizationIdentity(orgId, saved);

    if (data.address_line_1 && data.city && data.country) {
      await this.addAddress(
        orgId,
        {
          address_type: data.address_type || 'headquarters',
          address_line_1: data.address_line_1,
          city: data.city,
          state: data.state || '',
          country: data.country,
          pin_code: data.pin_code || '',
          district: '',
          is_primary: true,
        },
        actorId,
      );
    }

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'company_profile.create',
        resource_type: 'company_profile',
        resource_id: saved.id,
      });
    }

    return saved;
  }

  async getProfile(
    orgId: string,
    publicView = false,
  ): Promise<CompanyProfileWithRelations | null> {
    // The organisation row is the authority for account status and the
    // verification badge (admin decisions update it transactionally). The
    // company profile row is a denormalised copy and can lag behind.
    let publicOrgState: {
      status?: string;
      verification_status?: string;
    } | null = null;
    if (publicView) {
      const publicOrg = await this.orgRepo.findOne({
        where: { id: orgId },
        select: ['id', 'type', 'status', 'verification_status', 'is_active'],
      });
      publicOrgState = publicOrg;
      if (
        !publicOrg ||
        publicOrg.is_active === false ||
        String(publicOrg.type || '').toLowerCase() === 'personal' ||
        ['personal', 'suspended', 'blocked', 'deactivated', 'deleted'].includes(
          String(publicOrg.status || '').toLowerCase(),
        )
      ) {
        return null;
      }
    }
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
      relations: [
        'addresses',
        'contacts',
        'certifications',
        'documents',
        'reviews',
      ],
    });

    if (!profile) {
      try {
        const supplier = await this.supplierProfileRepo.findOne({
          where: { org_id: orgId },
        });
        if (!supplier) {
          return this.buildOrganizationFallback(orgId, publicView);
        }

        const capabilitiesObj = supplier.capabilities;
        const certificationsList = supplier.certifications || [];

        const mappedProfile: any = {
          id: supplier.id,
          org_id: supplier.org_id,
          company_name: supplier.company_name,
          company_type: capabilitiesObj?.manufacturing
            ? 'manufacturer'
            : capabilitiesObj?.oem
              ? 'oem'
              : 'Supplier',
          description: supplier.description,
          website: supplier.company_website,
          logo_url: null,
          founded_year: supplier.years_in_business
            ? new Date().getFullYear() - supplier.years_in_business
            : null,
          employee_count_range: supplier.employee_count
            ? String(supplier.employee_count)
            : null,
          revenue_range: supplier.annual_revenue
            ? `$${(supplier.annual_revenue / 1000000).toFixed(1)}M`
            : null,
          trust_score: supplier.trust_score || supplier.reliability_score || 0,
          is_premium: !!supplier.is_premium,
          verification_status:
            supplier.verification_status ||
            (supplier.is_verified ? 'verified' : 'unverified'),
          associated_companies: [],
          addresses: [
            {
              id: 'addr-1',
              address_line_1: 'Primary Industrial Facility',
              address_line_2: '',
              city: supplier.city || '',
              state: supplier.state || '',
              country: supplier.country || 'Global',
              pin_code: '',
              type: 'primary',
              is_primary: true,
            },
          ],
          contacts: [],
          certifications: certificationsList.map((c: any, idx: number) => ({
            id: `cert-${idx}`,
            type: c.name,
            number: c.number || 'N/A',
            issuing_body: 'Accredited Body',
            document_url: null,
          })),
          documents: [],
          reviews: [],
        };

        try {
          const reviews = await this.reviewRepo.find({
            where: { company_id: supplier.id, is_approved: true },
            order: { created_at: 'DESC' },
          });
          mappedProfile.reviews = reviews;
        } catch (err) {
          Logger.error(
            'Error fetching reviews in fallback:',
            err,
            PublicProfileService.name,
          );
        }

        return mappedProfile;
      } catch (err) {
        Logger.error(
          'Error in getProfile fallback lookup:',
          err,
          PublicProfileService.name,
        );
        return null;
      }
    }

    // A half-saved Business Identity is a personal account, exactly as the
    // identity endpoint reports. Never publish its company details.
    if (publicView && !isCompanyProfileComplete(profile)) {
      return null;
    }

    if (!profile.trust_score || profile.trust_score === 0) {
      await this.calculateTrustScore(profile);
    }

    if (publicView) {
      // Public responses must never leak private KYC documents, unmoderated
      // reviews or account-level notification/trading preferences.
      profile.documents = (profile.documents || []).filter(
        (doc) => doc.is_public && doc.is_active,
      );
      profile.reviews = (profile.reviews || []).filter(
        (review) => review.is_approved,
      );
      profile.addresses = (profile.addresses || []).filter(
        (address) => address.is_active !== false,
      );
      profile.contacts = (profile.contacts || []).filter(
        (contact) => contact.is_active !== false,
      );
      delete (profile as any).preferences;
      delete (profile as any).bank_details;
      // Statutory identifiers are KYC data, not public company information.
      // They must never be returned by the anonymous profile/supplier routes.
      delete (profile as any).registration_number;
      delete (profile as any).cin_number;
      delete (profile as any).pan_number;
      delete (profile as any).gst_number;
      delete (profile as any).iec_code;
      delete (profile as any).msme_number;
      // Contact details and exact coordinates belong to the organisation, not
      // to the anonymous web. Registration falls back to the owner's account
      // email/phone, so publishing these fields leaked personal data. Buyers
      // reach the company through in-platform inquiries and chat instead.
      (profile as any).email = null;
      (profile as any).phone = null;
      (profile as any).latitude = null;
      (profile as any).longitude = null;
      for (const address of (profile as any).addresses || []) {
        address.latitude = null;
        address.longitude = null;
      }

      // Keep both public projections in lockstep. Previously /orgs/:id
      // returned a stale "draft / unverified" profile while
      // /public/organizations/:id reported the live organisation state.
      if (publicOrgState) {
        if (publicOrgState.status) {
          (profile as any).status = publicOrgState.status;
        }
        if (publicOrgState.verification_status) {
          (profile as any).verification_status =
            publicOrgState.verification_status;
        }
        (profile as any).is_verified =
          String((profile as any).verification_status || '').toLowerCase() ===
          'verified';
      }
    }

    return profile;
  }

  /**
   * Save against the persisted company_profiles row rather than the public
   * organization fallback returned by getProfile(). Otherwise a first save
   * sees the fallback as an existing profile and updateProfile returns 404.
   */
  async upsertOwnProfile(
    orgId: string,
    data: CreateCompanyProfileDto & UpdateCompanyProfileDto,
    actorId?: string,
  ): Promise<CompanyProfile> {
    const persistedProfile = await this.profileRepo.findOne({
      where: { org_id: orgId },
      select: ['id'],
    });
    return persistedProfile
      ? this.updateProfile(orgId, data, actorId)
      : this.createProfile(orgId, data, actorId);
  }

  async getOwnProfileSetupStatus(orgId: string) {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
      select: [
        'id',
        'company_name',
        'email',
        'phone',
        'country',
        'company_type',
        'establishment_nature',
        'founded_year',
        'employee_count_range',
        'revenue_range',
        'logo_url',
        'latitude',
        'longitude',
        'description',
        'website',
        'registration_number',
        'gst_number',
        'pan_number',
        'verification_status',
        'status',
      ],
    });
    const missingRequired = profile
      ? getMissingCompanyProfileFields(profile)
      : getMissingCompanyProfileFields(null);
    const recommended: string[] = [];
    if (profile) {
      if (!profile.website?.trim()) recommended.push('Company website');
      if (
        !(
          profile.registration_number ||
          profile.gst_number ||
          profile.pan_number
        )
      ) {
        recommended.push('Registration or tax ID');
      }
    }
    const requiredCount = REQUIRED_COMPANY_PROFILE_FIELDS.length;
    const completedCount = Math.max(0, requiredCount - missingRequired.length);
    return {
      exists: Boolean(profile),
      can_view: Boolean(profile),
      is_complete: Boolean(profile) && missingRequired.length === 0,
      profile_id: profile?.id || null,
      company_name: profile?.company_name || null,
      verification_status: profile?.verification_status || null,
      status: profile?.status || null,
      completion_percent: profile
        ? Math.round((completedCount / requiredCount) * 100)
        : 0,
      missing_required: missingRequired,
      recommended,
    };
  }

  private async syncOrganizationIdentity(
    orgId: string,
    profile: Pick<
      CompanyProfile,
      | 'company_name'
      | 'company_type'
      | 'website'
      | 'email'
      | 'phone'
      | 'country'
      | 'description'
      | 'logo_url'
      | 'cover_image_url'
      | 'latitude'
      | 'longitude'
      | 'registration_number'
      | 'gst_number'
      | 'pan_number'
    >,
  ) {
    const companyType = String(profile.company_type || '').trim();
    const typeKey = companyType.toLowerCase().replace(/[\s-]+/g, '_');
    const organizationTypeByProfileType: Record<string, string> = {
      manufacturer: 'Manufacturer',
      oem: 'Manufacturer',
      distributor: 'Distributor',
      raw_materials: 'Supplier',
      services: 'ServiceProvider',
      service_provider: 'ServiceProvider',
      supplier: 'Supplier',
      buyer: 'Buyer',
      exporter: 'Exporter',
      importer: 'Importer',
      logistics_partner: 'LogisticsPartner',
      warehouse_operator: 'WarehouseOperator',
    };
    const normalizedType =
      organizationTypeByProfileType[typeKey] ||
      (companyType ? companyType : undefined);
    const current = await this.orgRepo.findOne({
      where: { id: orgId },
      select: ['id', 'status'],
    });
    // Finishing the company profile turns a personal account into a real
    // company. If the legacy status stays "personal", public product and
    // supplier listings keep hiding the organisation after onboarding.
    const promoteFromPersonal =
      String(current?.status || '').toLowerCase() === 'personal' &&
      isCompanyProfileComplete(profile);
    await this.orgRepo.update(orgId, {
      name: profile.company_name,
      ...(normalizedType ? { type: normalizedType } : {}),
      ...(promoteFromPersonal ? { status: 'active' } : {}),
      website: profile.website || null,
      // Business contact details are owned by the company profile but read by
      // buyers from the organisation row; publish them together.
      ...(profile.email ? { email: profile.email } : {}),
      ...(profile.phone ? { phone: profile.phone } : {}),
      ...(profile.country ? { country: profile.country } : {}),
      description: profile.description || null,
      logo_url: profile.logo_url || null,
      cover_image_url: profile.cover_image_url || null,
      latitude: profile.latitude ?? null,
      longitude: profile.longitude ?? null,
      registration_number:
        profile.registration_number ||
        profile.gst_number ||
        profile.pan_number ||
        null,
    });
    // Registration may have just promoted a personal account to a company;
    // let the API guard see the new kind immediately.
    invalidateOrganizationKind(orgId);
  }

  /**
   * Public identity resolver used by every partner surface (inquiries, chat,
   * connections, marketplace). One call answers the only question the UI needs:
   * is this organisation a company with a public profile, or a personal account
   * that has to be represented by its person. Personal accounts are otherwise
   * hidden from the company directory, which used to make their links dead-end
   * on product search.
   */
  async getOrgIdentity(orgId: string): Promise<PublicOrgIdentity | null> {
    const org = await this.orgRepo.findOne({ where: { id: orgId } });
    if (!org || org.is_active === false) return null;

    const status = String(org.status || '').toLowerCase();
    if (['suspended', 'blocked', 'deactivated', 'deleted'].includes(status)) {
      return null;
    }

    const legacyPersonal =
      String(org.type || '').toLowerCase() === 'personal' ||
      status === 'personal';
    // A published company profile always wins over a stale legacy org type —
    // but only once its mandatory identity details are complete. A half-saved
    // profile keeps the account on its personal workspace.
    const companyProfile = await this.profileRepo.findOne({
      where: { org_id: org.id },
      select: [
        'id',
        'company_name',
        'logo_url',
        'verification_status',
        'email',
        'phone',
        'country',
        'company_type',
        'establishment_nature',
        'founded_year',
        'employee_count_range',
        'revenue_range',
        'latitude',
        'longitude',
        'description',
      ],
    });
    const hasRegisteredCompany = Boolean(
      companyProfile && isCompanyProfileComplete(companyProfile),
    );

    if (hasRegisteredCompany || (!legacyPersonal && !companyProfile)) {
      const verification =
        org.verification_status ||
        companyProfile?.verification_status ||
        'unverified';
      return {
        org_id: org.id,
        kind: 'company',
        name: companyProfile?.company_name || org.name || 'Company',
        avatar_url: org.logo_url || companyProfile?.logo_url || null,
        headline: org.type || null,
        department: null,
        city: org.city || null,
        country: companyProfile?.country || org.country || null,
        verification_status: verification,
        member_since: org.created_at || null,
        is_verified: verification === 'verified',
        user: null,
      };
    }

    const user = await this.userRepo.findOne({
      where: { organization_id: org.id },
      order: { created_at: 'ASC' },
    });
    const fallbackName =
      this.stripPersonalSuffix(org.name) || 'Personal account';

    if (!user) {
      return {
        org_id: org.id,
        kind: 'personal',
        name: fallbackName,
        avatar_url: null,
        headline: null,
        department: null,
        city: org.city || null,
        country: org.country || null,
        verification_status: 'unverified',
        member_since: org.created_at || null,
        is_verified: false,
        user: null,
      };
    }

    return {
      org_id: org.id,
      kind: 'personal',
      name:
        `${user.first_name || ''} ${user.last_name || ''}`.trim() ||
        fallbackName,
      avatar_url: user.avatar_url || null,
      headline: user.role || null,
      department: user.department || null,
      city: user.city || org.city || null,
      country: user.country || org.country || null,
      verification_status: 'unverified',
      member_since: user.created_at || org.created_at || null,
      is_verified: !!user.email_verified,
      user: this.projectPublicUser(user),
    };
  }

  /**
   * Direct public person card (used by chat and connection contact lists).
   * Contact details stay private; only identity and role are projected.
   */
  async getPublicUser(userId: string): Promise<Record<string, unknown> | null> {
    const user = await this.userRepo.findOne({ where: { id: userId } });
    if (!user) return null;
    if (String(user.status || 'active').toLowerCase() !== 'active') {
      return null;
    }
    const org = await this.orgRepo.findOne({
      where: { id: user.organization_id },
    });
    if (!org || org.is_active === false) return null;

    const companyProfile = await this.profileRepo.findOne({
      where: { org_id: org.id },
      select: [
        'id',
        'company_name',
        'email',
        'phone',
        'company_type',
        'establishment_nature',
        'founded_year',
        'employee_count_range',
        'revenue_range',
        'logo_url',
        'latitude',
        'longitude',
        'description',
      ],
    });
    const legacyPersonal =
      String(org.type || '').toLowerCase() === 'personal' ||
      String(org.status || '').toLowerCase() === 'personal';
    const hasRegisteredCompany = Boolean(
      companyProfile && isCompanyProfileComplete(companyProfile),
    );
    // Keep the public person card on the same rule as /public/orgs/:id/identity:
    // an incomplete profile must not masquerade as a registered company.
    const kind: PublicEntityKind =
      hasRegisteredCompany || (!legacyPersonal && !companyProfile)
        ? 'company'
        : 'personal';

    return {
      ...this.projectPublicUser(user),
      org: {
        id: org.id,
        name:
          kind === 'personal'
            ? this.stripPersonalSuffix(org.name) || org.name
            : org.name,
        kind,
        logo_url: org.logo_url || null,
      },
    };
  }

  private projectPublicUser(user: User) {
    return {
      id: user.id,
      first_name: user.first_name || null,
      last_name: user.last_name || null,
      avatar_url: user.avatar_url || null,
      role: user.role || null,
      department: user.department || null,
      city: user.city || null,
      country: user.country || null,
      email_verified: !!user.email_verified,
      member_since: user.created_at || null,
    };
  }

  private stripPersonalSuffix(name?: string | null): string {
    return String(name || '')
      .replace(/\s*\(personal\)\s*$/i, '')
      .trim();
  }

  /**
   * A freshly registered organisation may publish products before it has a
   * company profile. Public supplier/company pages still need a usable payload
   * instead of an empty 200 response, so project the organisation itself and
   * only expose marketing-safe fields.
   */
  private async buildOrganizationFallback(
    orgId: string,
    publicView = false,
  ): Promise<any> {
    const org = await this.orgRepo.findOne({ where: { id: orgId } });
    if (
      !org ||
      org.is_active === false ||
      String(org.type || '').toLowerCase() === 'personal' ||
      ['personal', 'suspended', 'blocked', 'deactivated', 'deleted'].includes(
        String(org.status || '').toLowerCase(),
      )
    ) {
      return null;
    }

    const hasAddress = Boolean(org.address || org.city || org.country);
    return {
      id: org.id,
      org_id: org.id,
      company_name: org.name,
      company_type: org.type || 'Business',
      description: org.description || null,
      website: org.website || null,
      // Contact details live on the organisation row for accounts that never
      // created a company profile; without them the internal workspace view
      // hid the only reachable business email and phone. Anonymous callers get
      // null: the organisation row often carries the owner's account contacts.
      email: publicView ? null : org.email || null,
      phone: publicView ? null : org.phone || null,
      logo_url: org.logo_url || null,
      cover_image_url: org.cover_image_url || null,
      business_description: null,
      establishment_nature: null,
      legal_entity_name: null,
      founded_year: null,
      employee_count_range: null,
      revenue_range: null,
      social_links: org.social_links || null,
      trust_score: 0,
      rating: 0,
      total_reviews: 0,
      is_premium: false,
      is_verified: org.verification_status === 'verified',
      verification_status: org.verification_status || 'unverified',
      status: org.status || 'draft',
      latitude: publicView ? null : (org.latitude ?? null),
      longitude: publicView ? null : (org.longitude ?? null),
      city: org.city ?? null,
      state: org.state ?? null,
      country: org.country ?? null,
      pin_code: org.pin_code ?? null,
      associated_companies: [],
      addresses: hasAddress
        ? [
            {
              id: `org-address-${org.id}`,
              address_type: 'headquarters',
              address_line_1: org.address || '',
              address_line_2: '',
              city: org.city || '',
              state: org.state || '',
              country: org.country || '',
              pin_code: org.pin_code || '',
              latitude: publicView ? null : (org.latitude ?? null),
              longitude: publicView ? null : (org.longitude ?? null),
              is_primary: true,
              is_active: true,
            },
          ]
        : [],
      contacts: [],
      certifications: [],
      documents: [],
      reviews: [],
      created_at: org.created_at,
      updated_at: org.updated_at,
    };
  }

  async getProfileById(profileId: string): Promise<CompanyProfile | undefined> {
    return this.profileRepo.findOne({ where: { id: profileId } });
  }

  async updateProfile(
    orgId: string,
    data: UpdateCompanyProfileDto,
    actorId?: string,
  ): Promise<CompanyProfile> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) throw new NotFoundException('Company profile not found');

    const safeData = this.sanitizeCompanyProfileUpdate(data);

    // Completing the registration is all-or-nothing: an incomplete profile
    // cannot be saved into a state that still looks like a company.
    this.assertCompanyProfileComplete({
      ...profile,
      ...safeData,
    } as Partial<CompanyProfile>);

    // Enforce free tier associated companies limit (max 1 branch)
    if (
      safeData.associated_companies &&
      !profile.is_premium &&
      safeData.associated_companies.length > 1
    ) {
      throw new BadRequestException(
        'Free tier is limited to 1 associated branch location. Upgrade to Premium for unlimited locations.',
      );
    }

    Object.assign(profile, safeData);
    profile.updated_at = new Date();
    const saved = await this.profileRepo.save(profile);

    await this.syncOrganizationIdentity(orgId, saved);

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'company_profile.update',
        resource_type: 'company_profile',
        resource_id: profile.id,
      });
    }

    return saved;
  }

  private sanitizeCompanyProfileUpdate(
    data: UpdateCompanyProfileDto,
  ): Partial<UpdateCompanyProfileDto> {
    const {
      id,
      org_id,
      is_premium,
      trust_score,
      verification_status,
      is_verified,
      total_reviews,
      rating,
      created_at,
      updated_at,
      ...safeData
    } = data as UpdateCompanyProfileDto & Record<string, unknown>;

    void id;
    void org_id;
    void is_premium;
    void trust_score;
    void verification_status;
    void is_verified;
    void total_reviews;
    void rating;
    void created_at;
    void updated_at;

    // An empty contact field means "not provided": drop it instead of writing
    // an empty string over the organisation's published email/phone.
    for (const key of ['email', 'phone'] as const) {
      const value = (safeData as Record<string, unknown>)[key];
      if (typeof value === 'string' && !value.trim()) {
        delete (safeData as Record<string, unknown>)[key];
      }
    }

    // Direct-payment details are shown to buyers as links. Only web URLs are
    // safe there; anything else (javascript:, data:) is rejected outright.
    const paymentLink = (safeData as Record<string, unknown>).payment_link;
    if (typeof paymentLink === 'string') {
      const trimmed = paymentLink.trim();
      if (trimmed && !/^https?:\/\//i.test(trimmed)) {
        throw new BadRequestException(
          'Payment link must start with http:// or https://',
        );
      }
      (safeData as Record<string, unknown>).payment_link = trimmed || null;
    }
    const upiId = (safeData as Record<string, unknown>).payment_upi_id;
    if (typeof upiId === 'string') {
      (safeData as Record<string, unknown>).payment_upi_id =
        upiId.trim() || null;
    }
    const paymentNotes = (safeData as Record<string, unknown>).payment_notes;
    if (typeof paymentNotes === 'string') {
      (safeData as Record<string, unknown>).payment_notes =
        paymentNotes.trim() || null;
    }

    return safeData;
  }

  async updateStatus(
    orgId: string,
    status: string,
    actorId?: string,
  ): Promise<CompanyProfile> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) throw new NotFoundException('Company profile not found');

    profile.status = status as any;
    const saved = await this.profileRepo.save(profile);

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'company_profile.status_change',
        resource_type: 'company_profile',
        resource_id: profile.id,
        metadata: { new_status: status },
      });
    }

    return saved;
  }

  // ============================================================
  // Address Operations
  // ============================================================

  async addAddress(
    orgId: string,
    data: AddAddressDto,
    actorId?: string,
  ): Promise<CompanyAddress> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) throw new NotFoundException('Company profile not found');

    // Enforce free tier address limit (max 1 address)
    if (!profile.is_premium) {
      const activeCount = await this.addressRepo.count({
        where: { company_id: profile.id, is_active: true },
      });
      if (activeCount >= 1) {
        throw new BadRequestException(
          'Free tier is limited to 1 address location. Upgrade to Premium for unlimited locations.',
        );
      }
    }

    if (data.is_primary) {
      await this.addressRepo.update(
        { company_id: profile.id, is_primary: true },
        { is_primary: false },
      );
    }

    const address = this.addressRepo.create({
      ...data,
      company_id: profile.id,
    });
    const saved = await this.addressRepo.save(address);

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'address.add',
        resource_type: 'company_address',
        resource_id: saved.id,
      });
    }

    return saved;
  }

  async getAddresses(orgId: string): Promise<CompanyAddress[]> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) return [];
    return this.addressRepo.find({
      where: { company_id: profile.id, is_active: true },
    });
  }

  async updateAddress(
    orgId: string,
    addressId: string,
    data: Partial<AddAddressDto>,
    actorId?: string,
  ): Promise<CompanyAddress> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) throw new NotFoundException('Company profile not found');

    const address = await this.addressRepo.findOne({
      where: { id: addressId, company_id: profile.id },
    });
    if (!address) throw new NotFoundException('Address not found');

    if (data.is_primary) {
      await this.addressRepo.update(
        { company_id: profile.id, is_primary: true },
        { is_primary: false },
      );
    }

    // The controller forwards the raw body; never let it rewrite the owning
    // company or server-managed timestamps.
    const changes = pickDefined<CompanyAddress>(data, [
      'address_type',
      'address_line_1',
      'address_line_2',
      'city',
      'state',
      'country',
      'pin_code',
      'district',
      'latitude',
      'longitude',
      'is_primary',
      'is_active',
    ]);
    Object.assign(address, changes);
    const saved = await this.addressRepo.save(address);

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'address.update',
        resource_type: 'company_address',
        resource_id: addressId,
      });
    }

    return saved;
  }

  async deleteAddress(
    orgId: string,
    addressId: string,
    actorId?: string,
  ): Promise<{ message: string }> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) throw new NotFoundException('Company profile not found');

    const address = await this.addressRepo.findOne({
      where: { id: addressId, company_id: profile.id },
    });
    if (!address) throw new NotFoundException('Address not found');

    address.is_active = false;
    await this.addressRepo.save(address);

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'address.delete',
        resource_type: 'company_address',
        resource_id: addressId,
      });
    }

    return { message: 'Address deleted successfully' };
  }

  // ============================================================
  // Contact Operations
  // ============================================================

  async addContact(
    orgId: string,
    data: AddContactDto,
    actorId?: string,
  ): Promise<CompanyContact> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) throw new NotFoundException('Company profile not found');

    if (data.is_primary) {
      await this.contactRepo.update(
        { company_id: profile.id, is_primary: true },
        { is_primary: false },
      );
    }

    const contact = this.contactRepo.create({
      ...data,
      company_id: profile.id,
    });
    const saved = await this.contactRepo.save(contact);

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'contact.add',
        resource_type: 'company_contact',
        resource_id: saved.id,
      });
    }

    return saved;
  }

  async getContacts(orgId: string): Promise<CompanyContact[]> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) return [];
    return this.contactRepo.find({
      where: { company_id: profile.id, is_active: true },
    });
  }

  async updateContact(
    orgId: string,
    contactId: string,
    data: Partial<AddContactDto>,
    actorId?: string,
  ): Promise<CompanyContact> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) throw new NotFoundException('Company profile not found');

    const contact = await this.contactRepo.findOne({
      where: { id: contactId, company_id: profile.id },
    });
    if (!contact) throw new NotFoundException('Contact not found');

    if (data.is_primary) {
      await this.contactRepo.update(
        { company_id: profile.id, is_primary: true },
        { is_primary: false },
      );
    }

    const changes = pickDefined<CompanyContact>(data, [
      'contact_type',
      'first_name',
      'last_name',
      'email',
      'phone',
      'mobile',
      'designation',
      'department',
      'is_primary',
      'is_active',
    ]);
    Object.assign(contact, changes);
    const saved = await this.contactRepo.save(contact);

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'contact.update',
        resource_type: 'company_contact',
        resource_id: contactId,
      });
    }

    return saved;
  }

  async deleteContact(
    orgId: string,
    contactId: string,
    actorId?: string,
  ): Promise<{ message: string }> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) throw new NotFoundException('Company profile not found');

    const contact = await this.contactRepo.findOne({
      where: { id: contactId, company_id: profile.id },
    });
    if (!contact) throw new NotFoundException('Contact not found');

    contact.is_active = false;
    await this.contactRepo.save(contact);

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'contact.delete',
        resource_type: 'company_contact',
        resource_id: contactId,
      });
    }

    return { message: 'Contact deleted successfully' };
  }

  // ============================================================
  // Certification Operations
  // ============================================================

  async addCertification(
    orgId: string,
    data: AddCertificationDto,
    actorId?: string,
  ): Promise<CompanyCertification> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) throw new NotFoundException('Company profile not found');

    const cert = this.certRepo.create({
      ...data,
      company_id: profile.id,
      is_active: true,
    });
    const saved = await this.certRepo.save(cert);

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'certification.add',
        resource_type: 'company_certification',
        resource_id: saved.id,
      });
    }

    return saved;
  }

  async getCertifications(orgId: string): Promise<CompanyCertification[]> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) return [];
    return this.certRepo.find({
      where: { company_id: profile.id, is_active: true },
    });
  }

  async updateCertification(
    orgId: string,
    certId: string,
    data: Partial<AddCertificationDto>,
    actorId?: string,
  ): Promise<CompanyCertification> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) throw new NotFoundException('Company profile not found');

    const cert = await this.certRepo.findOne({
      where: { id: certId, company_id: profile.id },
    });
    if (!cert) throw new NotFoundException('Certification not found');

    const changes = pickDefined<CompanyCertification>(data, [
      'certification_type',
      'certification_number',
      'issuing_body',
      'issued_date',
      'expiry_date',
      'is_active',
      'document_url',
      'scope_of_certification',
    ]);
    Object.assign(cert, changes);
    const saved = await this.certRepo.save(cert);

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'certification.update',
        resource_type: 'company_certification',
        resource_id: certId,
      });
    }

    return saved;
  }

  async deleteCertification(
    orgId: string,
    certId: string,
    actorId?: string,
  ): Promise<{ message: string }> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) throw new NotFoundException('Company profile not found');

    const cert = await this.certRepo.findOne({
      where: { id: certId, company_id: profile.id },
    });
    if (!cert) throw new NotFoundException('Certification not found');

    cert.is_active = false;
    await this.certRepo.save(cert);

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'certification.delete',
        resource_type: 'company_certification',
        resource_id: certId,
      });
    }

    return { message: 'Certification deleted successfully' };
  }

  // ============================================================
  // Document Operations
  // ============================================================

  async uploadDocument(
    orgId: string,
    data: UploadDocumentDto,
    actorId?: string,
  ): Promise<CompanyDocument> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) throw new NotFoundException('Company profile not found');

    const doc = this.docRepo.create({ ...data, company_id: profile.id });
    const saved = await this.docRepo.save(doc);

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'document.upload',
        resource_type: 'company_document',
        resource_id: saved.id,
      });
    }

    return saved;
  }

  async getDocuments(orgId: string): Promise<CompanyDocument[]> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) return [];
    return this.docRepo.find({
      where: { company_id: profile.id, is_active: true },
    });
  }

  async deleteDocument(
    orgId: string,
    docId: string,
    actorId?: string,
  ): Promise<{ message: string }> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) throw new NotFoundException('Company profile not found');

    const doc = await this.docRepo.findOne({
      where: { id: docId, company_id: profile.id },
    });
    if (!doc) throw new NotFoundException('Document not found');

    doc.is_active = false;
    await this.docRepo.save(doc);

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'document.delete',
        resource_type: 'company_document',
        resource_id: docId,
      });
    }

    return { message: 'Document deleted successfully' };
  }

  // ============================================================
  // Verification Operations
  // ============================================================

  async submitVerification(
    orgId: string,
    data: SubmitVerificationDto,
    actorId?: string,
  ): Promise<VerificationCase> {
    // The check-then-insert runs inside a transaction so two concurrent
    // submissions cannot both observe "no pending case". A partial unique
    // index (added in the hardening migration) is the final guard.
    const saved = await this.verificationRepo.manager.transaction(
      async (manager) => {
        const caseRepo = manager.getRepository(VerificationCase);
        const existing = await caseRepo.findOne({
          where: { org_id: orgId, status: In(['pending', 'in_review']) },
        });
        if (existing)
          throw new ConflictException('A verification case is already pending');

        const previousAttempts = await caseRepo.count({
          where: { org_id: orgId },
        });

        let created: VerificationCase;
        try {
          created = await caseRepo.save(
            caseRepo.create({
              org_id: orgId,
              status: 'pending',
              verification_type: data.verification_type,
              evidence_docs: data.evidence_docs,
              notes: data.notes,
              submitted_by: actorId,
              submitted_at: new Date(),
              attempts: previousAttempts + 1,
            }),
          );
        } catch (error) {
          if (this.isUniqueViolation(error)) {
            throw new ConflictException(
              'A verification case is already pending',
            );
          }
          throw error;
        }

        // A submission puts the company into the review queue immediately so
        // the public badge and the admin queue agree on its state. Existing
        // verified companies are not downgraded by an additional submission.
        const orgRepo = manager.getRepository(Organization);
        const org = await orgRepo.findOne({ where: { id: orgId } });
        if (org && org.verification_status !== 'verified') {
          org.verification_status = 'pending';
          await orgRepo.save(org);
        }
        const profileRepo = manager.getRepository(CompanyProfile);
        const profile = await profileRepo.findOne({ where: { org_id: orgId } });
        if (profile && !profile.is_verified) {
          profile.verification_status = 'pending';
          await profileRepo.save(profile);
        }

        return created;
      },
    );

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'verification.submit',
        resource_type: 'verification_case',
        resource_id: saved.id,
        metadata: {
          verification_type: data.verification_type,
          evidence_count: Array.isArray(data.evidence_docs)
            ? data.evidence_docs.length
            : 0,
          attempt: saved.attempts,
        },
      });
    }

    return saved;
  }

  async getVerificationStatus(orgId: string): Promise<any[]> {
    const cases = await this.verificationRepo.find({
      where: { org_id: orgId },
      order: { created_at: 'DESC' },
      take: 100,
    });
    return this.attachVerificationPeople(cases);
  }

  /**
   * Platform-side verification queue.
   *
   * Cases were only ever readable by the submitting tenant, which left
   * `reviewVerification` with no caller: a submitted request could never be
   * approved or rejected.
   */
  async listPendingVerifications(
    status?: 'pending' | 'in_review' | 'approved' | 'rejected',
  ): Promise<any[]> {
    const where = status
      ? { status }
      : { status: In(['pending', 'in_review']) };
    const cases = await this.verificationRepo.find({
      where,
      order: { created_at: 'ASC' },
      take: 200,
    });
    const enriched = await this.attachVerificationPeople(cases);
    const orgIds = [...new Set(cases.map((item) => item.org_id))];
    const orgs = orgIds.length
      ? await this.orgRepo.find({
          where: { id: In(orgIds) },
          select: [
            'id',
            'name',
            'type',
            'verification_status',
            'logo_url',
            'city',
            'country',
            'created_at',
          ],
        })
      : [];
    const byId = new Map(orgs.map((org) => [org.id, org]));
    return enriched.map((item) => ({
      ...item,
      organization: byId.get(item.org_id) || null,
    }));
  }

  async getVerificationCase(caseId: string): Promise<any> {
    const case_ = await this.verificationRepo.findOne({
      where: { id: caseId },
    });
    if (!case_) throw new NotFoundException('Verification case not found');
    const [row] = await this.attachVerificationPeople([case_]);
    const organization = await this.orgRepo.findOne({
      where: { id: case_.org_id },
      select: [
        'id',
        'name',
        'type',
        'verification_status',
        'logo_url',
        'city',
        'country',
        'created_at',
      ],
    });
    return { ...row, organization: organization || null };
  }

  /** Adds submitter/reviewer display names without exposing credentials. */
  private async attachVerificationPeople(cases: VerificationCase[]) {
    const userIds = [
      ...new Set(
        cases
          .flatMap((item) => [item.submitted_by, item.reviewed_by])
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const users = userIds.length
      ? await this.userRepo.find({
          where: { id: In(userIds) },
          select: ['id', 'first_name', 'last_name', 'email', 'role'],
        })
      : [];
    const byId = new Map(
      users.map((user) => [
        user.id,
        {
          id: user.id,
          name:
            `${user.first_name || ''} ${user.last_name || ''}`.trim() ||
            user.email,
          email: user.email,
          role: user.role,
        },
      ]),
    );
    return cases.map((item) => ({
      ...item,
      submitted_by_user: item.submitted_by
        ? byId.get(item.submitted_by) || null
        : null,
      reviewed_by_user: item.reviewed_by
        ? byId.get(item.reviewed_by) || null
        : null,
    }));
  }

  async reviewVerification(
    caseId: string,
    status: 'approved' | 'rejected' | 'in_review',
    notes: string,
    reviewerId: string,
  ): Promise<VerificationCase> {
    const saved = await this.verificationRepo.manager.transaction(
      async (manager) => {
        const caseRepo = manager.getRepository(VerificationCase);
        const before = await caseRepo.findOne({ where: { id: caseId } });
        if (!before) throw new NotFoundException('Verification case not found');
        if (['approved', 'rejected'].includes(before.status)) {
          throw new ConflictException(
            `This verification case was already ${before.status} and can no longer be changed`,
          );
        }

        const update: Partial<VerificationCase> = {
          status,
          reviewed_by: reviewerId,
          reviewed_at: new Date(),
        };
        if (notes) {
          // Applicant notes stay immutable; reviewer feedback is stored
          // separately and mirrored into rejection_reason for rejections.
          update.review_notes = notes;
          if (status === 'rejected') update.rejection_reason = notes;
        }

        // Conditional update: exactly one reviewer can move a case from
        // pending/in_review into a terminal decision. A racing reviewer gets a
        // conflict instead of silently overwriting the first decision.
        const result = await manager
          .createQueryBuilder()
          .update(VerificationCase)
          .set(update)
          .where('id = :caseId', { caseId })
          .andWhere('status IN (:...reviewable)', {
            reviewable: ['pending', 'in_review'],
          })
          .execute();
        if (!result.affected) {
          throw new ConflictException(
            'This verification case has already been decided',
          );
        }

        const org = await manager
          .getRepository(Organization)
          .findOne({ where: { id: before.org_id } });
        const profile = await manager
          .getRepository(CompanyProfile)
          .findOne({ where: { org_id: before.org_id } });

        if (status === 'approved') {
          if (org) {
            org.verification_status = 'verified';
            await manager.getRepository(Organization).save(org);
          }
          if (profile) {
            profile.verification_status = 'verified';
            profile.is_verified = true;
            await manager.getRepository(CompanyProfile).save(profile);
          }
        } else if (status === 'rejected') {
          if (org) {
            org.verification_status = 'rejected';
            await manager.getRepository(Organization).save(org);
          }
          if (profile) {
            profile.verification_status = 'rejected';
            profile.is_verified = false;
            await manager.getRepository(CompanyProfile).save(profile);
          }
        } else if (org?.verification_status !== 'verified') {
          // Moving to in-review keeps the company visibly in the queue.
          if (org) {
            org.verification_status = 'pending';
            await manager.getRepository(Organization).save(org);
          }
          if (profile && !profile.is_verified) {
            profile.verification_status = 'pending';
            await manager.getRepository(CompanyProfile).save(profile);
          }
        }

        const savedCase = await caseRepo.findOne({ where: { id: caseId } });
        if (!savedCase) {
          throw new NotFoundException('Verification case not found');
        }
        return savedCase;
      },
    );

    await this.auditService.log({
      organization_id: saved.org_id,
      actor_user_id: reviewerId,
      action: `verification.${status}`,
      resource_type: 'verification_case',
      resource_id: saved.id,
      metadata: { notes },
    });
    return saved;
  }

  // ============================================================
  // Review Operations
  // ============================================================

  async submitReview(
    orgId: string,
    data: SubmitReviewDto,
    actorId?: string,
  ): Promise<Review> {
    if (!actorId) {
      throw new UnauthorizedException('Sign in to submit a review');
    }

    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) throw new NotFoundException('Company profile not found');

    // A company's own members must not review their own company.
    const reviewer = await this.userRepo.findOne({
      where: { id: actorId },
      select: ['id', 'organization_id'],
    });
    if (reviewer?.organization_id === orgId) {
      throw new BadRequestException('You cannot review your own company');
    }
    if (!reviewer?.organization_id) {
      throw new ForbiddenException(
        'Complete your account before reviewing a company',
      );
    }

    // Reviews are trust signals, not open comments: only a workspace that has
    // actually traded with the company can review it. A delivered marketplace
    // order in either direction, or an accepted procurement quote from this
    // company, counts as proof of a completed transaction.
    const traded = await this.hasCompletedTrade(
      profile.org_id,
      reviewer.organization_id,
    );
    if (!traded) {
      throw new ForbiddenException(
        'You can review this company after a delivered order or an accepted quote',
      );
    }

    // One review per user per company prevents rating manipulation.
    const existing = await this.reviewRepo.findOne({
      where: { company_id: profile.id, reviewer_id: actorId },
    });
    if (existing) {
      throw new ConflictException('You have already reviewed this company');
    }

    const reviewerOrg = await this.orgRepo.findOne({
      where: { id: reviewer.organization_id },
      select: ['id', 'name', 'type'],
    });
    const allowedTypes = new Set(['product', 'service', 'overall']);

    const review = this.reviewRepo.create({
      ...data,
      review_type: allowedTypes.has(String(data.review_type || ''))
        ? data.review_type
        : 'overall',
      company_id: profile.id,
      reviewer_id: actorId,
      reviewer_name:
        reviewerOrg && reviewerOrg.type !== 'personal'
          ? reviewerOrg.name
          : 'Verified buyer',
      // Eligibility was proven by a completed transaction above.
      is_verified: true,
      // Held for moderation; only approved reviews count towards rating.
      is_approved: false,
    });
    return this.reviewRepo.save(review);
  }

  private async hasCompletedTrade(
    companyOrgId: string,
    reviewerOrgId: string,
  ): Promise<boolean> {
    const order = await this.marketplaceOrderRepo.findOne({
      where: [
        {
          buyer_org_id: reviewerOrgId,
          seller_org_id: companyOrgId,
          status: 'delivered',
        },
        {
          buyer_org_id: companyOrgId,
          seller_org_id: reviewerOrgId,
          status: 'delivered',
        },
      ],
    });
    if (order) return true;

    const acceptedQuote = await this.quoteRepo
      .createQueryBuilder('quote')
      .innerJoin(QuoteRequest, 'request', 'request.id = quote.quote_request_id')
      .where('quote.organization_id = :companyOrgId', { companyOrgId })
      .andWhere('request.organization_id = :reviewerOrgId', { reviewerOrgId })
      .andWhere('quote.status = :status', { status: 'accepted' })
      .getOne();
    return Boolean(acceptedQuote);
  }

  async moderateReview(
    orgId: string,
    reviewId: string,
    approve: boolean,
    actorId?: string,
  ): Promise<Review> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) throw new NotFoundException('Company profile not found');

    const review = await this.reviewRepo.findOne({
      where: { id: reviewId, company_id: profile.id },
    });
    if (!review) throw new NotFoundException('Review not found');

    review.is_approved = approve;
    const saved = await this.reviewRepo.save(review);
    await this.recalculateRating(profile.id);

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: approve ? 'review.approve' : 'review.reject',
        resource_type: 'review',
        resource_id: reviewId,
      });
    }
    return saved;
  }

  async respondToReview(
    orgId: string,
    reviewId: string,
    responseText: string,
    actorId?: string,
  ): Promise<Review> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) throw new NotFoundException('Company profile not found');

    const review = await this.reviewRepo.findOne({
      where: { id: reviewId, company_id: profile.id },
    });
    if (!review) throw new NotFoundException('Review not found');

    const text = String(responseText ?? '').trim();
    if (text.length > 2000) {
      throw new BadRequestException(
        'Review response must be 2000 characters or fewer',
      );
    }

    review.response = text
      ? {
          response_text: text,
          responded_by: actorId || '',
          responded_at: new Date().toISOString(),
        }
      : null;
    const saved = await this.reviewRepo.save(review);

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: text ? 'review.response' : 'review.response_removed',
        resource_type: 'review',
        resource_id: reviewId,
      });
    }
    return saved;
  }

  async getReviewsForModeration(orgId: string): Promise<Review[]> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) return [];
    return this.reviewRepo.find({
      where: { company_id: profile.id },
      order: { created_at: 'DESC' },
    });
  }

  private async recalculateRating(companyId: string): Promise<void> {
    const profile = await this.profileRepo.findOne({
      where: { id: companyId },
    });
    if (!profile) return;
    const reviews = await this.reviewRepo.find({
      where: { company_id: companyId, is_approved: true },
    });
    profile.rating = reviews.length
      ? Math.round(
          (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) * 10,
        ) / 10
      : 0;
    profile.total_reviews = reviews.length;
    await this.profileRepo.save(profile);
  }

  async getReviews(orgId: string): Promise<Review[]> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) return [];
    return this.reviewRepo.find({
      where: { company_id: profile.id, is_approved: true },
      order: { created_at: 'DESC' },
    });
  }

  // ============================================================
  // Product Specialization Operations
  // ============================================================

  async getSpecializations(orgId: string): Promise<ProductSpecialization[]> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) return [];
    return this.specRepo.find({ where: { company_id: profile.id } });
  }

  async addSpecialization(
    orgId: string,
    data: Partial<ProductSpecialization>,
    actorId?: string,
  ): Promise<ProductSpecialization> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) throw new NotFoundException('Company profile not found');

    const spec = this.specRepo.create({
      ...data,
      company_id: profile.id,
    } as any);
    const saved = (await this.specRepo.save(
      spec,
    )) as unknown as ProductSpecialization;

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'specialization.add',
        resource_type: 'product_specialization',
        resource_id: saved.id,
      });
    }

    return saved;
  }

  async updateSpecialization(
    orgId: string,
    specId: string,
    data: Partial<ProductSpecialization>,
    actorId?: string,
  ): Promise<ProductSpecialization> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) throw new NotFoundException('Company profile not found');

    const spec = await this.specRepo.findOne({
      where: { id: specId, company_id: profile.id },
    });
    if (!spec) throw new NotFoundException('Product specialization not found');

    const changes = pickDefined<ProductSpecialization>(data, [
      'category_name',
      'description',
      'capabilities',
      'specialization_type',
      'since_year',
    ]);
    Object.assign(spec, changes);
    const saved = await this.specRepo.save(spec);

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'specialization.update',
        resource_type: 'product_specialization',
        resource_id: specId,
      });
    }

    return saved;
  }

  async deleteSpecialization(
    orgId: string,
    specId: string,
    actorId?: string,
  ): Promise<{ message: string }> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) throw new NotFoundException('Company profile not found');

    const spec = await this.specRepo.findOne({
      where: { id: specId, company_id: profile.id },
    });
    if (!spec) throw new NotFoundException('Product specialization not found');

    await this.specRepo.remove(spec);

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'specialization.delete',
        resource_type: 'product_specialization',
        resource_id: specId,
      });
    }

    return { message: 'Product specialization deleted successfully' };
  }

  // ============================================================
  // Capability Operations
  // ============================================================

  async getCapabilities(orgId: string): Promise<Capability[]> {
    const profile = await this.profileRepo.findOne({
      where: { org_id: orgId },
    });
    if (!profile) return [];
    return this.capabilityRepo.find({
      where: { organization_id: orgId, is_active: true },
    });
  }

  async addCapability(
    orgId: string,
    data: Partial<Capability>,
    actorId?: string,
  ): Promise<Capability> {
    const cap = this.capabilityRepo.create({
      ...data,
      organization_id: orgId,
    } as any);
    const saved = (await this.capabilityRepo.save(
      cap,
    )) as unknown as Capability;

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'capability.add',
        resource_type: 'capability',
        resource_id: saved.id,
      });
    }

    return saved;
  }

  async updateCapability(
    orgId: string,
    capId: string,
    data: Partial<Capability>,
    actorId?: string,
  ): Promise<Capability> {
    const cap = await this.capabilityRepo.findOne({
      where: { id: capId, organization_id: orgId },
    });
    if (!cap) throw new NotFoundException('Capability not found');

    const changes = pickDefined<Capability>(data, [
      'name',
      'description',
      'category',
      'certifications',
      'capacity_value',
      'capacity_unit',
      'machines',
      'materials',
      'processes',
      'industries_served',
      'quality_standards',
      'min_order_quantity',
      'lead_time_standard',
      'is_active',
    ]);
    Object.assign(cap, changes);
    const saved = await this.capabilityRepo.save(cap);

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'capability.update',
        resource_type: 'capability',
        resource_id: capId,
      });
    }

    return saved;
  }

  async deleteCapability(
    orgId: string,
    capId: string,
    actorId?: string,
  ): Promise<{ message: string }> {
    const cap = await this.capabilityRepo.findOne({
      where: { id: capId, organization_id: orgId },
    });
    if (!cap) throw new NotFoundException('Capability not found');

    cap.is_active = false;
    await this.capabilityRepo.save(cap);

    if (actorId) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'capability.delete',
        resource_type: 'capability',
        resource_id: capId,
      });
    }

    return { message: 'Capability deleted successfully' };
  }

  // ============================================================
  // Supplier Discovery
  // ============================================================

  async searchSuppliers(
    options: SearchSuppliersDto,
  ): Promise<{ suppliers: any[]; total: number; totalPages: number }> {
    const {
      q,
      category,
      location,
      verification_status,
      min_rating,
      type,
      has_certification,
      page = 1,
      limit = 20,
      sort_by,
      sort_order,
    } = options;

    // Search-first keeps unbounded company scans out of discovery. Explicit
    // filters (category, country/location, type, verification, rating) are a
    // bounded way to browse, so they are allowed without a search term.
    const searchTerm = String(q || '').trim();
    const hasFilters = Boolean(
      category ||
      location ||
      verification_status ||
      type ||
      has_certification ||
      (min_rating !== undefined && Number.isFinite(Number(min_rating))),
    );
    if (searchTerm.length < 2 && !hasFilters) {
      return { suppliers: [], total: 0, totalPages: 0 };
    }

    const query = this.profileRepo
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.organization', 'org')
      .leftJoinAndSelect('p.certifications', 'certs')
      .leftJoin(
        'catalog_products',
        'prod',
        "prod.organization_id = org.id AND prod.status = 'active' AND prod.is_active = true AND prod.visibility = 'public'",
      )
      .where('p.is_active = true AND org.is_active = true')
      .andWhere("(org.type IS NULL OR LOWER(org.type) != 'personal')")
      .andWhere(
        `(org.status IS NULL OR LOWER(org.status) NOT IN ('personal', 'suspended', 'blocked', 'deactivated', 'deleted'))`,
      );

    // Search company name OR product name
    if (searchTerm.length >= 2)
      query.andWhere(
        '(LOWER(p.company_name) LIKE :q OR LOWER(org.name) LIKE :q OR LOWER(prod.name) LIKE :q)',
        {
          q: `%${searchTerm.toLowerCase()}%`,
        },
      );
    if (category)
      query.andWhere('prod.category_id = :categoryId', {
        categoryId: String(category),
      });
    if (location)
      query.andWhere(
        new Brackets((where) => {
          where
            .where('LOWER(org.state) LIKE :loc', {
              loc: `%${location.toLowerCase()}%`,
            })
            .orWhere('LOWER(org.country) LIKE :loc', {
              loc: `%${location.toLowerCase()}%`,
            });
        }),
      );
    if (verification_status)
      query.andWhere('LOWER(p.verification_status) = :vs', {
        vs: String(verification_status).toLowerCase(),
      });
    if (min_rating && Number.isFinite(Number(min_rating)))
      query.andWhere('p.rating >= :mr', { mr: Number(min_rating) });
    if (type)
      query.andWhere('LOWER(org.type) = :type', {
        type: String(type).toLowerCase(),
      });
    if (has_certification) query.andWhere('certs.id IS NOT NULL');

    // Deduplicate results when joining products (one company may have many products matching)
    query.distinct(true);

    const total = await query.getCount();

    const sortColumn =
      sort_by === 'rating'
        ? 'p.rating'
        : sort_by === 'name'
          ? 'p.company_name'
          : 'p.created_at';
    // ORDER BY direction can never be parameterised, so only accept the two
    // literals instead of concatenating user input (which caused SQL 500s).
    const sortDirection =
      String(sort_order || 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
    query
      .orderBy(sortColumn, sortDirection)
      .addOrderBy('p.id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    const suppliers = await query.getMany();

    // Public discovery must not expose KYC identifiers, bank details or
    // account preferences. Return a compact, explicitly whitelisted shape.
    const supplierFields = [
      'id',
      'org_id',
      'company_name',
      'company_type',
      'description',
      'founded_year',
      'employee_count_range',
      'revenue_range',
      'website',
      'social_links',
      'logo_url',
      'cover_image_url',
      'latitude',
      'longitude',
      'business_description',
      'key_products',
      'infrastructure_details',
      'moq_capability',
      'establishment_nature',
      'legal_entity_name',
      'status',
      'verification_status',
      'trust_score',
      'is_premium',
      'is_active',
      'is_verified',
      'rating',
      'total_reviews',
      'created_at',
      'updated_at',
    ] as const;
    const orgFields = [
      'id',
      'name',
      'type',
      'city',
      'state',
      'country',
      'logo_url',
      'cover_image_url',
      'status',
      'verification_status',
    ] as const;
    const publicSuppliers = suppliers.map((profile: any) => {
      const result: any = {};
      for (const field of supplierFields) result[field] = profile[field];
      result.certifications = (profile.certifications || []).map(
        (cert: any) => ({
          id: cert.id,
          type: cert.type,
          name: cert.name,
          number: cert.number,
          issuing_body: cert.issuing_body,
          valid_until: cert.valid_until,
        }),
      );
      if (profile.organization) {
        result.organization = {};
        for (const field of orgFields) {
          result.organization[field] = profile.organization[field];
        }
      }
      return result;
    });

    const totalPages = Math.ceil(total / limit);
    return { suppliers: publicSuppliers, total, totalPages };
  }

  async getSupplierDiscovery(
    orgId: string,
  ): Promise<CompanyProfileWithRelations | null> {
    return this.getProfile(orgId, true);
  }

  async calculateTrustScore(profile: CompanyProfile): Promise<void> {
    let score = 0;
    const weights: Record<string, number> = {
      basic_info: 10,
      certifications: 20,
      contacts: 10,
      verification: 30,
      reviews: 20,
    };

    if (profile.company_name && profile.description)
      score += weights.basic_info;
    else if (profile.company_name) score += weights.basic_info * 0.5;

    if (profile.certifications && profile.certifications.length > 0) {
      score += Math.min(
        weights.certifications,
        weights.certifications * (profile.certifications.length / 3),
      );
    }

    if (profile.contacts && profile.contacts.length > 0)
      score += weights.contacts;

    if (profile.verification_status === 'verified')
      score += weights.verification;
    else if (profile.verification_status === 'pending')
      score += weights.verification * 0.3;

    // Only moderated reviews count towards the public trust score; otherwise
    // an unapproved spam review changes the rating before review.
    const approvedReviews = (profile.reviews || []).filter(
      (review) => review.is_approved,
    );
    if (approvedReviews.length > 0) {
      const avgRating =
        approvedReviews.reduce((s, r) => s + r.rating, 0) /
        approvedReviews.length;
      score += weights.reviews * (avgRating / 5);
    }

    profile.trust_score = Math.round(score * 100) / 100;
    await this.profileRepo.save(profile);
  }

  /** Postgres and SQLite report unique-constraint failures differently. */
  private isUniqueViolation(error: any): boolean {
    const code = error?.code || error?.driverError?.code;
    return (
      code === '23505' ||
      code === 'SQLITE_CONSTRAINT' ||
      String(error?.message || '').includes('UNIQUE constraint failed')
    );
  }
}
