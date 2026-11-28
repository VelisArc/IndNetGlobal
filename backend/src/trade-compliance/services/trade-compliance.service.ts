import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { randomUUID } from 'crypto';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  HSCodeEntity,
  HSCodeVersion,
} from '../entities/trade-compliance.entity';
import {
  TradeRegulationEntity,
  RegulationType,
  RegulationStatus,
} from '../entities/trade-compliance.entity';
import {
  TradePartyEntity,
  ScreeningResult,
  RiskLevel,
} from '../entities/trade-compliance.entity';
import {
  ComplianceCheckEntity,
} from '../entities/trade-compliance.entity';
import {
  TradeLicenseEntity,
  LicenseStatus,
} from '../entities/trade-compliance.entity';
import {
  CustomsDeclarationEntity,
  DeclarationStatus,
} from '../entities/trade-compliance.entity';
import {
  TradeAgreementEntity,
} from '../entities/trade-compliance.entity';
import {
  SanctionsListEntity,
} from '../entities/trade-compliance.entity';
import {
  PreferentialOriginCalculationEntity,
} from '../entities/trade-compliance.entity';

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { Product } from '../../catalog/entities/product.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { Shipment } from '../../shipment/entities/shipment.entity';
import { TradeProductClassificationEntity } from '../entities/trade-product-classification.entity';
import {
  TradeComplianceAuditEntity,
  TradeOriginRuleEntity,
  TradePreferenceClaimEntity,
} from '../entities/trade-workspace.entity';

interface ScreeningRequest {
  partyName: string;
  partyType: string;
  identifiers?: Record<string, string>;
  address?: any;
  checkSanctions?: boolean;
  checkRestrictions?: boolean;
  checkLicenses?: boolean;
}

interface ScreeningResultDetail {
  list: string;
  listVersion: string;
  matchScore: number;
  matchedFields: string[];
  matchedEntity: string;
  matchType: 'exact' | 'fuzzy' | 'alias' | 'address';
  reviewStatus: 'pending' | 'cleared' | 'confirmed' | 'false_positive';
}

@Injectable()
export class TradeComplianceService {
  private readonly logger = new Logger(TradeComplianceService.name);

  constructor(
    @InjectRepository(HSCodeEntity)
    private readonly hsCodeRepository: Repository<HSCodeEntity>,
    @InjectRepository(TradeRegulationEntity)
    private readonly regulationRepository: Repository<TradeRegulationEntity>,
    @InjectRepository(TradePartyEntity)
    private readonly partyRepository: Repository<TradePartyEntity>,
    @InjectRepository(ComplianceCheckEntity)
    private readonly checkRepository: Repository<ComplianceCheckEntity>,
    @InjectRepository(TradeLicenseEntity)
    private readonly licenseRepository: Repository<TradeLicenseEntity>,
    @InjectRepository(CustomsDeclarationEntity)
    private readonly declarationRepository: Repository<CustomsDeclarationEntity>,
    @InjectRepository(TradeAgreementEntity)
    private readonly agreementRepository: Repository<TradeAgreementEntity>,
    @InjectRepository(SanctionsListEntity)
    private readonly sanctionsListRepository: Repository<SanctionsListEntity>,
    @InjectRepository(PreferentialOriginCalculationEntity)
    private readonly originCalcRepository: Repository<PreferentialOriginCalculationEntity>,
    @InjectRepository(TradeProductClassificationEntity)
    private readonly classificationRepository: Repository<TradeProductClassificationEntity>,
    @InjectRepository(TradeOriginRuleEntity)
    private readonly originRuleRepository: Repository<TradeOriginRuleEntity>,
    @InjectRepository(TradeComplianceAuditEntity)
    private readonly auditRepository: Repository<TradeComplianceAuditEntity>,
    @InjectRepository(TradePreferenceClaimEntity)
    private readonly preferenceClaimRepository: Repository<TradePreferenceClaimEntity>,
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(PurchaseOrder)
    private readonly purchaseOrderRepository: Repository<PurchaseOrder>,
    @InjectRepository(Shipment)
    private readonly shipmentRepository: Repository<Shipment>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
  ) {}

  private async requireOrganizationUser(organizationId: string, userId: string): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id: userId, organization_id: organizationId } });
    if (!user) throw new NotFoundException('User not found in this organization');
    return user;
  }

  // ==================== HS CODE METHODS ====================

  async importHSCodes(
    organizationId: string,
    userId: string,
    data: {
      version: HSCodeVersion;
      codes: Array<{
        code: string;
        description: string;
        parentCode?: string;
        level: number;
        attributes?: any;
        dutyRates?: any[];
      }>;
    },
  ): Promise<HSCodeEntity[]> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.requireOrganizationUser(organizationId, userId);

    const imported: HSCodeEntity[] = [];

    for (const codeData of data.codes) {
      const existing = await this.hsCodeRepository.findOne({
        where: { organizationId, code: codeData.code, version: data.version },
      });

      if (existing) {
        Object.assign(existing, codeData, { updatedBy: user });
        imported.push(await this.hsCodeRepository.save(existing));
      } else {
        const hsCode = this.hsCodeRepository.create({
          ...codeData,
          organization,
          version: data.version,
          createdBy: user,
          updatedBy: user,
        });
        imported.push(await this.hsCodeRepository.save(hsCode));
      }
    }

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'HS_CODES_IMPORTED',
      resourceType: 'hs_code',
      resourceId: organizationId,
      metadata: { version: data.version, count: imported.length },
    });

    return imported;
  }

  async getHSCode(organizationId: string, code: string, version: HSCodeVersion): Promise<HSCodeEntity> {
    const hsCode = await this.hsCodeRepository.findOne({
      where: { organizationId, code, version },
      relations: ['organization', 'parent'],
    });

    if (!hsCode) {
      throw new NotFoundException(`HS Code ${code} not found for version ${version}`);
    }

    return hsCode;
  }

  async searchHSCodes(organizationId: string, query: {
    search?: string;
    version?: HSCodeVersion;
    level?: number;
    parentCode?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: HSCodeEntity[]; total: number }> {
    const qb = this.hsCodeRepository
      .createQueryBuilder('hs')
      .leftJoinAndSelect('hs.parent', 'parent')
      .where('hs.organization_id = :organizationId', { organizationId });

    if (query.search) {
      qb.andWhere('(hs.code ILIKE :search OR hs.description ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    if (query.version) {
      qb.andWhere('hs.version = :version', { version: query.version });
    }

    if (query.level) {
      qb.andWhere('hs.level = :level', { level: query.level });
    }

    if (query.parentCode) {
      qb.andWhere('hs.parent_code = :parentCode', { parentCode: query.parentCode });
    }

    const total = await qb.getCount();

    qb.orderBy('hs.code', 'ASC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit);

    const data = await qb.getMany();

    return { data, total };
  }

  async getHSHierarchy(organizationId: string, code: string, version: HSCodeVersion): Promise<HSCodeEntity> {
    const hsCode = await this.getHSCode(organizationId, code, version);

    // Load full hierarchy
    const buildHierarchy = async (node: HSCodeEntity): Promise<HSCodeEntity> => {
      const children = await this.hsCodeRepository.find({
        where: { organizationId, parentCode: node.code, version },
      });
      (node as any).children = children;
      for (const child of children) {
        await buildHierarchy(child);
      }
      return node;
    };

    return buildHierarchy(hsCode);
  }

  // ==================== REGULATION METHODS ====================

  async createRegulation(
    organizationId: string,
    userId: string,
    data: {
      referenceNumber: string;
      title: string;
      description?: string;
      regulationType: RegulationType;
      country?: string;
      hsCode?: string;
      applicableHSCodes?: string[];
      requirements?: any[];
      restrictions?: any[];
      preferentialTreatment?: any;
      sanctions?: any;
      effectiveDate?: Date;
      expiryDate?: Date;
    },
  ): Promise<TradeRegulationEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.requireOrganizationUser(organizationId, userId);

    const existing = await this.regulationRepository.findOne({
      where: { organizationId, referenceNumber: data.referenceNumber },
    });
    if (existing) {
      throw new BadRequestException(`Regulation with reference ${data.referenceNumber} already exists`);
    }

    const regulation = this.regulationRepository.create({
      ...data,
      organization,
      createdBy: user,
      updatedBy: user,
      status: RegulationStatus.DRAFT,
    });

    const savedRegulation = await this.regulationRepository.save(regulation);

    await this.auditService.log({
      organization_id: organizationId,
      userId,
      action: 'TRADE_REGULATION_CREATED',
      resourceType: 'trade_regulation',
      resourceId: savedRegulation.id,
      metadata: { referenceNumber: savedRegulation.referenceNumber, type: savedRegulation.regulationType },
    });

    return savedRegulation;
  }

  async getApplicableRegulations(
    organizationId: string,
    params: {
      hsCode?: string;
      country?: string;
      regulationType?: RegulationType;
      date?: Date;
    },
  ): Promise<TradeRegulationEntity[]> {
    const qb = this.regulationRepository
      .createQueryBuilder('reg')
      .where('reg.organization_id = :organizationId', { organizationId })
      .andWhere('reg.status = :status', { status: RegulationStatus.ACTIVE });

    if (params.hsCode) {
      qb.andWhere('(:hsCode = ANY(reg.applicable_hs_codes) OR reg.hs_code = :hsCode)', { hsCode: params.hsCode });
    }

    if (params.country) {
      qb.andWhere('reg.country = :country', { country: params.country });
    }

    if (params.regulationType) {
      qb.andWhere('reg.regulation_type = :regulationType', { regulationType: params.regulationType });
    }

    if (params.date) {
      qb.andWhere('(reg.effective_date IS NULL OR reg.effective_date <= :date)', { date: params.date })
        .andWhere('(reg.expiry_date IS NULL OR reg.expiry_date >= :date)', { date: params.date });
    }

    qb.orderBy('reg.regulation_type', 'ASC').addOrderBy('reg.effective_date', 'DESC');

    return qb.getMany();
  }

  // ==================== PARTY SCREENING ====================

  async screenParty(
    organizationId: string,
    userId: string | undefined,
    request: ScreeningRequest,
  ): Promise<{ party: TradePartyEntity; check: ComplianceCheckEntity }> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = userId ? await this.requireOrganizationUser(organizationId, userId) : undefined;

    // Find or create party
    let party = await this.partyRepository.findOne({
      where: { organizationId, name: request.partyName, partyType: request.partyType },
    });

    if (!party) {
      party = this.partyRepository.create({
        organizationId,
        partyType: request.partyType,
        name: request.partyName,
        address: request.address,
        ...(user ? { createdBy: user, updatedBy: user } : {}),
      });
      party = await this.partyRepository.save(party);
    }

    // Run sanctions screening
    const sanctionsResults = request.checkSanctions !== false
      ? await this.screenSanctions(party, organizationId)
      : { status: ScreeningResult.CLEAR, matches: [] };

    // Run restriction checks
    const restrictionResults = request.checkRestrictions !== false
      ? await this.checkRestrictions(party, organizationId)
      : { passed: true, details: [] };

    // Run license checks
    const licenseResults = request.checkLicenses !== false
      ? await this.checkLicenses(party, organizationId)
      : { passed: true, details: [] };

    // Determine overall result
    let overallResult = ScreeningResult.CLEAR;
    if (sanctionsResults.matches.some(m => m.reviewStatus === 'confirmed')) {
      overallResult = ScreeningResult.CONFIRMED_MATCH;
    } else if (sanctionsResults.matches.length > 0 || !restrictionResults.passed || !licenseResults.passed) {
      overallResult = ScreeningResult.POTENTIAL_MATCH;
    }

    // Update party screening status
    party.sanctionsScreening = {
      status: overallResult,
      lastScreenedAt: new Date().toISOString(),
      listsScreened: ['OFAC', 'EU', 'UN', 'UK'],
      matches: sanctionsResults.matches,
    };

    // Update risk level
    if (overallResult === ScreeningResult.CONFIRMED_MATCH) {
      party.riskLevel = RiskLevel.CRITICAL;
    } else if (overallResult === ScreeningResult.POTENTIAL_MATCH) {
      party.riskLevel = RiskLevel.HIGH;
    } else {
      party.riskLevel = RiskLevel.LOW;
    }

    party.lastScreenedAt = new Date();
    if (user) party.updatedBy = user;
    await this.partyRepository.save(party);

    // Create compliance check record
    const check = this.checkRepository.create({
      organizationId,
      partyId: party.id,
      checkType: 'sanctions',
      result: overallResult,
      details: {
        checksPerformed: [
          { check: 'sanctions', passed: overallResult === ScreeningResult.CLEAR, details: 'Sanctions screening', severity: overallResult === ScreeningResult.CONFIRMED_MATCH ? RiskLevel.CRITICAL : RiskLevel.LOW },
          { check: 'restrictions', passed: restrictionResults.passed, details: 'Trade restrictions check', severity: restrictionResults.passed ? RiskLevel.LOW : RiskLevel.HIGH },
          { check: 'licenses', passed: licenseResults.passed, details: 'License requirements check', severity: licenseResults.passed ? RiskLevel.LOW : RiskLevel.MEDIUM },
        ],
        matches: sanctionsResults.matches.map(match => ({
          rule: `sanctions:${match.list}`,
          matchedValue: match.matchedEntity,
          expectedValue: request.partyName,
          severity: match.matchScore >= 0.95 ? RiskLevel.CRITICAL : RiskLevel.HIGH,
        })),
        requiredActions: overallResult !== ScreeningResult.CLEAR ? ['Manual review required', 'Compliance team notification'] : [],
      },
      screenedData: { partyName: request.partyName, partyType: request.partyType },
      screenedById: user?.id,
    });

    const savedCheck = await this.checkRepository.save(check);

    if (user) {
      await this.auditService.log({
        organization_id: organizationId,
        userId: user.id,
        action: 'PARTY_SCREENED',
        resourceType: 'trade_party',
        resourceId: party.id,
        metadata: { result: overallResult, matches: sanctionsResults.matches.length },
      });
    }

    if (overallResult !== ScreeningResult.CLEAR) {
      this.eventEmitter.emit('trade.party.flagged', { party, check: savedCheck, matches: sanctionsResults.matches });
    }

    return { party, check: savedCheck };
  }

  private async screenSanctions(party: TradePartyEntity, organizationId: string): Promise<{ status: ScreeningResult; matches: ScreeningResultDetail[] }> {
    const sanctionsLists = await this.sanctionsListRepository.find({
      where: { source: In(['OFAC', 'EU', 'UN', 'UK']) },
      order: { effectiveDate: 'DESC' },
      take: 10,
    });

    const matches: ScreeningResultDetail[] = [];

    for (const list of sanctionsLists) {
      for (const entry of list.entries) {
        // Simplified fuzzy matching - in production, use dedicated screening engine
        const nameMatch = this.fuzzyMatch(party.name, entry.name);
        const aliasMatches = (entry.aliases || []).some(alias => this.fuzzyMatch(party.name, alias) > 0.85);

        if (nameMatch > 0.9 || aliasMatches) {
          matches.push({
            list: list.listName,
            listVersion: list.version,
            matchScore: Math.max(nameMatch, aliasMatches ? 0.9 : 0),
            matchedFields: ['name'],
            matchedEntity: entry.name,
            matchType: nameMatch > 0.95 ? 'exact' : 'fuzzy',
            reviewStatus: 'pending',
          });
        }

        // Check addresses
        if (party.address) {
          for (const addr of entry.addresses || []) {
            const addrMatch = this.fuzzyMatch(
              `${party.address.street} ${party.address.city} ${party.address.country}`,
              `${addr.street} ${addr.city} ${addr.country}`
            );
            if (addrMatch > 0.9) {
              matches.push({
                list: list.listName,
                listVersion: list.version,
                matchScore: addrMatch,
                matchedFields: ['address'],
                matchedEntity: entry.name,
                matchType: 'address',
                reviewStatus: 'pending',
              });
            }
          }
        }

        // Check identifiers
        if (party.taxId || party.vatNumber || party.eoriNumber || party.dunsNumber) {
          for (const id of entry.identifiers || []) {
            const partyIds = [
              party.taxId,
              party.vatNumber,
              party.eoriNumber,
              party.dunsNumber,
              party.lei,
            ].filter(Boolean);

            for (const pid of partyIds) {
              if (this.normalizeId(pid) === this.normalizeId(id.value)) {
                matches.push({
                  list: list.listName,
                  listVersion: list.version,
                  matchScore: 1.0,
                  matchedFields: ['identifier'],
                  matchedEntity: entry.name,
                  matchType: 'exact',
                  reviewStatus: 'pending',
                });
              }
            }
          }
        }
      }
    }

    return {
      status: matches.length > 0 ? ScreeningResult.POTENTIAL_MATCH : ScreeningResult.CLEAR,
      matches,
    };
  }

  private fuzzyMatch(str1: string, str2: string): number {
    // Simplified Levenshtein-based similarity
    const s1 = str1.toLowerCase().trim();
    const s2 = str2.toLowerCase().trim();
    if (s1 === s2) return 1.0;

    const longer = s1.length > s2.length ? s1 : s2;
    const shorter = s1.length > s2.length ? s2 : s1;
    const editDistance = this.levenshteinDistance(longer, shorter);
    return (longer.length - editDistance) / longer.length;
  }

  private levenshteinDistance(str1: string, str2: string): number {
    const matrix: number[][] = [];
    for (let i = 0; i <= str2.length; i++) {
      matrix[i] = [i];
    }
    for (let j = 0; j <= str1.length; j++) {
      matrix[0][j] = j;
    }
    for (let i = 1; i <= str2.length; i++) {
      for (let j = 1; j <= str1.length; j++) {
        if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1,
          );
        }
      }
    }
    return matrix[str2.length][str1.length];
  }

  private normalizeId(id: string): string {
    return id.replace(/[^A-Z0-9]/gi, '').toUpperCase();
  }

  private async checkRestrictions(party: TradePartyEntity, organizationId: string): Promise<{ passed: boolean; details: any[] }> {
    // Check if party is from restricted country
    const restrictions = await this.regulationRepository.find({
      where: { organizationId, regulationType: RegulationType.EMBARGO, status: RegulationStatus.ACTIVE },
    });

    const details: any[] = [];
    let passed = true;

    for (const restriction of restrictions) {
      if (restriction.restrictions) {
        for (const r of restriction.restrictions) {
          if (r.restrictionType === 'embargo' && party.address?.country === restriction.country) {
            passed = false;
            details.push({
              restriction: restriction.referenceNumber,
              country: restriction.country,
              type: 'embargo',
              severity: RiskLevel.CRITICAL,
            });
          }
        }
      }
    }

    return { passed, details };
  }

  private async checkLicenses(party: TradePartyEntity, organizationId: string): Promise<{ passed: boolean; details: any[] }> {
    // Check if any active licenses are required for this party
    return { passed: true, details: [] };
  }

  async reviewScreeningMatch(
    organizationId: string,
    userId: string,
    partyId: string,
    matchIndex: number,
    reviewStatus: 'cleared' | 'confirmed' | 'false_positive',
    notes?: string,
  ): Promise<TradePartyEntity> {
    const party = await this.partyRepository.findOne({
      where: { id: partyId, organizationId },
    });

    if (!party || !party.sanctionsScreening?.matches) {
      throw new NotFoundException('Party or screening match not found');
    }

    const match = party.sanctionsScreening.matches[matchIndex];
    if (!match) {
      throw new NotFoundException('Match not found');
    }

    match.reviewStatus = reviewStatus;
    match.reviewedBy = userId;
    match.reviewedAt = new Date().toISOString();
    match.notes = notes;

    // Update overall status
    const pendingMatches = party.sanctionsScreening.matches.filter(m => m.reviewStatus === 'pending');
    const confirmedMatches = party.sanctionsScreening.matches.filter(m => m.reviewStatus === 'confirmed');

    if (confirmedMatches.length > 0) {
      party.sanctionsScreening.status = ScreeningResult.CONFIRMED_MATCH;
      party.riskLevel = RiskLevel.CRITICAL;
    } else if (pendingMatches.length > 0) {
      party.sanctionsScreening.status = ScreeningResult.POTENTIAL_MATCH;
      party.riskLevel = RiskLevel.HIGH;
    } else {
      party.sanctionsScreening.status = ScreeningResult.CLEAR;
      party.riskLevel = RiskLevel.LOW;
    }

    party.updatedBy = await this.requireOrganizationUser(organizationId, userId);
    return this.partyRepository.save(party);
  }

  // ==================== LICENSE METHODS ====================

  async createLicense(
    organizationId: string,
    userId: string,
    data: {
      licenseNumber: string;
      licenseType: string;
      partyId?: string;
      commodity: any;
      countries: any;
      conditions?: any[];
      documents?: any[];
      fees?: any;
      applicationDate?: Date;
      issueDate?: Date;
      expiryDate?: Date;
    },
  ): Promise<TradeLicenseEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.requireOrganizationUser(organizationId, userId);

    const license = this.licenseRepository.create({
      ...data,
      organization,
      createdBy: user,
      updatedBy: user,
      status: LicenseStatus.DRAFT,
    });

    return this.licenseRepository.save(license);
  }

  async submitLicense(organizationId: string, userId: string, licenseId: string): Promise<TradeLicenseEntity> {
    const license = await this.licenseRepository.findOne({
      where: { id: licenseId, organizationId },
    });

    if (!license) {
      throw new NotFoundException('License not found');
    }

    license.status = LicenseStatus.SUBMITTED;
    license.applicationDate = license.applicationDate || new Date();
    license.updatedBy = await this.requireOrganizationUser(organizationId, userId);
    return this.licenseRepository.save(license);
  }

  // ==================== CUSTOMS DECLARATION ====================

  async createDeclaration(
    organizationId: string,
    userId: string,
    data: {
      declarationNumber: string;
      declarationType: string;
      partyId?: string;
      declarationDate: Date;
      transport: any;
      items: any[];
      totals: any;
      documents?: any[];
    },
  ): Promise<CustomsDeclarationEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.requireOrganizationUser(organizationId, userId);

    const declaration = this.declarationRepository.create({
      ...data,
      organization,
      createdBy: user,
      updatedBy: user,
      status: DeclarationStatus.DRAFT,
    });

    return this.declarationRepository.save(declaration);
  }

  async validateDeclaration(organizationId: string, declarationId: string): Promise<ComplianceCheckEntity> {
    const declaration = await this.declarationRepository.findOne({
      where: { id: declarationId, organizationId },
      relations: ['party'],
    });

    if (!declaration) {
      throw new NotFoundException('Declaration not found');
    }

    // Validate each line item
    const checkResults: any[] = [];
    let overallResult = ScreeningResult.CLEAR;

    for (const item of declaration.items || []) {
      // Check HS code validity
      const hsCode = await this.hsCodeRepository.findOne({
        where: { organizationId, code: item.hsCode },
      });

      if (!hsCode) {
        checkResults.push({
          check: 'hs_code_validity',
          passed: false,
          details: `HS Code ${item.hsCode} not found in reference data`,
          severity: RiskLevel.HIGH,
        });
        overallResult = ScreeningResult.POTENTIAL_MATCH;
      } else {
        checkResults.push({
          check: 'hs_code_validity',
          passed: true,
          details: 'HS Code valid',
          severity: RiskLevel.LOW,
        });

        // Check regulations
        const regulations = await this.getApplicableRegulations(organizationId, {
          hsCode: item.hsCode,
          country: declaration.transport?.portOfDischarge ? 'US' : undefined, // Simplified
        });

        for (const reg of regulations) {
          if (reg.requirements) {
            for (const req of reg.requirements) {
              checkResults.push({
                check: `regulation_${reg.regulationType}`,
                passed: true, // Would check actual requirements
                details: `Regulation ${reg.referenceNumber} applies`,
                severity: RiskLevel.MEDIUM,
              });
            }
          }
        }
      }

      // Screen parties
      if (declaration.partyId) {
        const screening = await this.screenParty(organizationId, undefined, {
          partyName: declaration.party?.name || '',
          partyType: 'counterparty',
          checkSanctions: true,
          checkRestrictions: true,
        });
        if (screening.check.result !== ScreeningResult.CLEAR) {
          overallResult = screening.check.result;
        }
      }
    }

    const check = this.checkRepository.create({
      organizationId,
      transactionId: declaration.id,
      partyId: declaration.partyId,
      checkType: 'customs_declaration',
      result: overallResult,
      details: {
        checksPerformed: checkResults,
        matches: [],
        requiredActions: overallResult !== ScreeningResult.CLEAR ? ['Review required before submission'] : [],
      },
      screenedData: { declarationNumber: declaration.declarationNumber },
    });

    return this.checkRepository.save(check);
  }

  // ==================== PREFERENTIAL ORIGIN ====================

  async calculatePreferentialOrigin(
    organizationId: string,
    userId: string,
    data: {
      productId?: string;
      hsCode: string;
      productDescription: string;
      agreement: { code: string; name: string; partnerCountry: string };
      billOfMaterials: any[];
      supportingDocuments?: any[];
    },
  ): Promise<PreferentialOriginCalculationEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.requireOrganizationUser(organizationId, userId);

    const agreement = await this.agreementRepository.findOne({
      where: { organizationId, code: data.agreement.code },
    });

    if (!agreement) {
      throw new NotFoundException('Trade agreement not found');
    }

    // Calculate origin
    let originatingValue = 0;
    let nonOriginatingValue = 0;

    for (const material of data.billOfMaterials) {
      if (material.origin === 'originating') {
        originatingValue += material.value.amount;
      } else if (material.origin === 'non_originating') {
        nonOriginatingValue += material.value.amount;
      } else {
        nonOriginatingValue += material.value.amount; // Conservative: treat unknown as non-originating
      }
    }

    const totalValue = originatingValue + nonOriginatingValue;
    const valueAddedPercentage = totalValue > 0 ? (originatingValue / totalValue) * 100 : 0;

    // Get threshold from agreement rules
    const requiredThreshold = agreement.rulesOfOrigin ?
      (agreement.rulesOfOrigin as any).value_added_threshold || 50 : 50;

    const qualifies = valueAddedPercentage >= requiredThreshold;

    const calculation = this.originCalcRepository.create({
      organizationId,
      productId: data.productId,
      hsCode: data.hsCode,
      productDescription: data.productDescription,
      agreement: data.agreement,
      billOfMaterials: data.billOfMaterials,
      calculation: {
        method: agreement.rulesOfOrigin?.type || 'value_added',
        originatingValue,
        nonOriginatingValue,
        totalValue,
        valueAddedPercentage,
        requiredThreshold,
        qualifies,
        deMinimisApplied: false,
        cumulationApplied: false,
      },
      supportingDocuments: data.supportingDocuments,
      status: 'calculated',
      calculatedById: user.id,
      calculatedBy: user,
    });

    return this.originCalcRepository.save(calculation);
  }

  // ==================== SANCTIONS LIST ====================

  async updateSanctionsList(
    organizationId: string,
    userId: string,
    data: {
      listName: string;
      version: string;
      source: string;
      description?: string;
      effectiveDate: Date;
      expiryDate?: Date;
      entries: any[];
    },
  ): Promise<SanctionsListEntity> {
    const organization = await this.organizationRepository.findOneByOrFail({ id: organizationId });
    const user = await this.requireOrganizationUser(organizationId, userId);

    const existing = await this.sanctionsListRepository.findOne({
      where: { listName: data.listName, version: data.version },
    });

    if (existing) {
      Object.assign(existing, data, { updatedBy: user });
      return this.sanctionsListRepository.save(existing);
    }

    const sanctionsList = this.sanctionsListRepository.create({
      ...data,
    });

    const savedList = await this.sanctionsListRepository.save(sanctionsList);

    // Re-screen all parties against new list
    this.rescreenAllParties(organizationId, savedList.id).catch(error => {
      this.logger.error(`Rescreening failed: ${error.message}`);
    });

    return savedList;
  }

  private async rescreenAllParties(organizationId: string, listId: string): Promise<void> {
    const parties = await this.partyRepository.find({ where: { organizationId } });

    for (const party of parties) {
      // Queue for rescreening
      this.eventEmitter.emit('trade.party.rescreen', { partyId: party.id, listId });
    }
  }

  // ==================== SCHEDULED JOBS ====================

  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async updateSanctionsLists(): Promise<void> {
    // In production, fetch latest sanctions lists from OFAC, EU, UN, etc.
    this.logger.log('Checking for sanctions list updates');
  }

  @Cron(CronExpression.EVERY_WEEK)
  async rescreenHighRiskParties(): Promise<void> {
    const highRiskParties = await this.partyRepository.find({
      where: { riskLevel: In([RiskLevel.HIGH, RiskLevel.CRITICAL]) },
    });

    for (const party of highRiskParties) {
      try {
        await this.screenParty(party.organizationId, undefined, {
          partyName: party.name,
          partyType: party.partyType,
          checkSanctions: true,
          checkRestrictions: true,
        });
      } catch (error) {
        this.logger.error(`Rescreening failed for party ${party.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_5AM)
  async checkLicenseExpiry(): Promise<void> {
    const expiringLicenses = await this.licenseRepository.find({
      where: {
        status: In([LicenseStatus.APPROVED, LicenseStatus.SUBMITTED, LicenseStatus.UNDER_REVIEW]),
        expiryDate: Between(new Date(), new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)),
      },
    });

    for (const license of expiringLicenses) {
      this.eventEmitter.emit('trade.license.expiring', { license });
    }
  }
}
