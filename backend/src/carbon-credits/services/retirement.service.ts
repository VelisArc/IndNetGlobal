import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RetirementEntity, RetirementStatus, RetirementPurpose } from '../entities/retirement.entity';
import { CarbonCreditEntity, CreditStatus } from '../entities/carbon-credit.entity';
import { CarbonProjectEntity } from '../entities/carbon-project.entity';
import { RegistryIntegrationService } from './registry-integration.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

interface RetirementRequest {
  organizationId: string;
  projectId?: string;
  creditIds?: string[];
  quantityTco2e: number;
  purpose: RetirementPurpose;
  beneficiaryName?: string;
  beneficiaryType?: string;
  beneficiaryId?: string;
  beneficiaryDetails?: Record<string, any>;
  publicMessage?: string;
  isPublic?: boolean;
  registryAccountId?: string;
}

@Injectable()
export class RetirementService {
  private readonly logger = new Logger(RetirementService.name);

  constructor(
    @InjectRepository(RetirementEntity)
    private readonly retirementRepo: Repository<RetirementEntity>,
    @InjectRepository(CarbonCreditEntity)
    private readonly creditRepo: Repository<CarbonCreditEntity>,
    @InjectRepository(CarbonProjectEntity)
    private readonly projectRepo: Repository<CarbonProjectEntity>,
    private readonly registryService: RegistryIntegrationService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async requestRetirement(request: RetirementRequest): Promise<RetirementEntity> {
    // Validate credits if provided
    if (request.creditIds && request.creditIds.length > 0) {
      const credits = await this.creditRepo.findByIds(request.creditIds);
      const totalQuantity = credits.reduce((sum, c) => sum + Number(c.quantity_tco2e), 0);
      if (totalQuantity < request.quantityTco2e) {
        throw new Error(`Insufficient credit quantity: ${totalQuantity} < ${request.quantityTco2e}`);
      }

      // Check all credits are available for retirement
      const unavailable = credits.filter(c => c.status !== CreditStatus.HELD && c.status !== CreditStatus.ISSUED);
      if (unavailable.length > 0) {
        throw new Error(`${unavailable.length} credits are not available for retirement`);
      }
    }

    // If no specific credits, find available credits from project
    let creditIds = request.creditIds || [];
    if (!creditIds.length && request.projectId) {
      const availableCredits = await this.creditRepo.find({
        where: {
          project_id: request.projectId,
          status: CreditStatus.HELD,
          owner_organization_id: request.organizationId,
        },
        take: 100,
      });

      let accumulated = 0;
      for (const credit of availableCredits) {
        creditIds.push(credit.id);
        accumulated += Number(credit.quantity_tco2e);
        if (accumulated >= request.quantityTco2e) break;
      }

      if (accumulated < request.quantityTco2e) {
        throw new Error(`Insufficient available credits in project ${request.projectId}`);
      }
    }

    const retirement = this.retirementRepo.create({
      organization_id: request.organizationId,
      project_id: request.projectId,
      credit_serial_numbers: creditIds.join(','),
      quantity_tco2e: request.quantityTco2e,
      status: RetirementStatus.PENDING,
      purpose: request.purpose,
      beneficiary_name: request.beneficiaryName,
      beneficiary_type: request.beneficiaryType,
      beneficiary_id: request.beneficiaryId,
      beneficiary_details: request.beneficiaryDetails,
      public_message: request.publicMessage,
      is_public: request.isPublic || false,
    });

    const saved = await this.retirementRepo.save(retirement);

    // Process retirement asynchronously
    this.processRetirement(saved.id, request.registryAccountId).catch(err => {
      this.logger.error(`Retirement processing failed: ${err.message}`);
    });

    return saved;
  }

  private async processRetirement(retirementId: string, registryAccountId?: string): Promise<void> {
    const retirement = await this.retirementRepo.findOne({ where: { id: retirementId } });
    if (!retirement) return;

    retirement.status = RetirementStatus.PROCESSING;
    await this.retirementRepo.save(retirement);

    try {
      const creditIds = retirement.credit_serial_numbers.split(',').filter(Boolean);

      if (registryAccountId) {
        // Retire via registry
        await this.registryService.retireCredits({
          accountId: registryAccountId,
          creditIds,
          quantityTco2e: retirement.quantity_tco2e,
          beneficiaryName: retirement.beneficiary_name || 'Unknown',
          beneficiaryType: retirement.beneficiary_type || 'organization',
          purpose: retirement.purpose,
        });
      } else {
        // Local retirement (update credit statuses)
        await this.creditRepo
          .createQueryBuilder()
          .update(CarbonCreditEntity)
          .set({ status: CreditStatus.RETIRED })
          .where('id IN (:...ids)', { ids: creditIds })
          .execute();
      }

      retirement.status = RetirementStatus.COMPLETED;
      retirement.retired_at = new Date();
      retirement.registry_retirement_date = new Date();
      retirement.registry_retirement_id = `ret_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      // Generate certificate
      if (retirement.project_id) {
        const project = await this.projectRepo.findOne({ where: { id: retirement.project_id } });
        if (project) {
          retirement.certificate_number = `CRT-${project.standard}-${retirement.id.substr(0, 8).toUpperCase()}`;
          retirement.certificate_data = {
            standard: project.standard,
            project_name: project.name,
            vintage: new Date().getFullYear(),
            quantity: retirement.quantity_tco2e,
            retirement_date: new Date(),
            beneficiary: retirement.beneficiary_name || 'Anonymous',
            purpose: retirement.purpose,
            unique_id: retirement.certificate_number,
          };
        }
      }

      await this.retirementRepo.save(retirement);

      this.eventEmitter.emit('carbon.retirement.completed', {
        retirementId: retirement.id,
        quantity: retirement.quantity_tco2e,
        projectId: retirement.project_id,
        beneficiary: retirement.beneficiary_name,
      });

    } catch (error) {
      retirement.status = RetirementStatus.FAILED;
      await this.retirementRepo.save(retirement);

      this.eventEmitter.emit('carbon.retirement.failed', {
        retirementId: retirement.id,
        error: error.message,
      });
    }
  }

  async getRetirement(id: string): Promise<RetirementEntity | null> {
    return this.retirementRepo.findOne({ where: { id } });
  }

  async getRetirements(organizationId: string, filters?: {
    status?: RetirementStatus;
    purpose?: RetirementPurpose;
    projectId?: string;
    fromDate?: Date;
    toDate?: Date;
  }): Promise<RetirementEntity[]> {
    const query = this.retirementRepo.createQueryBuilder('r')
      .where('r.organization_id = :orgId', { orgId: organizationId });

    if (filters?.status) {
      query.andWhere('r.status = :status', { status: filters.status });
    }
    if (filters?.purpose) {
      query.andWhere('r.purpose = :purpose', { purpose: filters.purpose });
    }
    if (filters?.projectId) {
      query.andWhere('r.project_id = :projectId', { projectId: filters.projectId });
    }
    if (filters?.fromDate) {
      query.andWhere('r.created_at >= :fromDate', { fromDate: filters.fromDate });
    }
    if (filters?.toDate) {
      query.andWhere('r.created_at <= :toDate', { toDate: filters.toDate });
    }

    return query.orderBy('r.created_at', 'DESC').getMany();
  }

  async getRetirementCertificate(retirementId: string): Promise<{
    certificateNumber: string;
    certificateData: RetirementEntity['certificate_data'] | null;
    certificateUrl?: string;
  } | null> {
    const retirement = await this.getRetirement(retirementId);
    if (!retirement || retirement.status !== RetirementStatus.COMPLETED) {
      return null;
    }

    return {
      certificateNumber: retirement.certificate_number || '',
      certificateData: retirement.certificate_data ?? null,
      certificateUrl: retirement.certificate_url,
    };
  }

  async verifyRetirement(certificateNumber: string): Promise<{
    valid: boolean;
    retirement?: RetirementEntity;
    details?: string;
  }> {
    const retirement = await this.retirementRepo.findOne({
      where: { certificate_number: certificateNumber },
    });

    if (!retirement) {
      return { valid: false, details: 'Certificate not found' };
    }

    if (retirement.status !== RetirementStatus.COMPLETED) {
      return { valid: false, details: 'Retirement not completed', retirement };
    }

    return { valid: true, retirement };
  }

  async getRetirementStats(organizationId: string): Promise<{
    totalRetirements: number;
    totalQuantityTco2e: number;
    byPurpose: Record<RetirementPurpose, number>;
    byStatus: Record<RetirementStatus, number>;
    byProject: Array<{ projectId: string; projectName: string; quantity: number }>;
    publicRetirements: number;
  }> {
    const retirements = await this.retirementRepo.find({
      where: { organization_id: organizationId },
    });

    const byPurpose: Record<RetirementPurpose, number> = {} as any;
    const byStatus: Record<RetirementStatus, number> = {} as any;
    const projectMap = new Map<string, { name: string; quantity: number }>();

    let totalQuantity = 0;
    let publicRetirements = 0;

    for (const r of retirements) {
      byPurpose[r.purpose] = (byPurpose[r.purpose] || 0) + 1;
      byStatus[r.status] = (byStatus[r.status] || 0) + 1;

      if (r.status === RetirementStatus.COMPLETED) {
        totalQuantity += Number(r.quantity_tco2e);

        if (r.project_id) {
          const existing = projectMap.get(r.project_id) || { name: '', quantity: 0 };
          if (!existing.name) {
            const project = await this.projectRepo.findOne({ where: { id: r.project_id } });
            existing.name = project?.name || 'Unknown';
          }
          existing.quantity += Number(r.quantity_tco2e);
          projectMap.set(r.project_id, existing);
        }
      }

      if (r.is_public) publicRetirements++;
    }

    return {
      totalRetirements: retirements.length,
      totalQuantityTco2e: totalQuantity,
      byPurpose,
      byStatus,
      byProject: Array.from(projectMap.entries()).map(([projectId, data]) => ({
        projectId,
        projectName: data.name,
        quantity: data.quantity,
      })),
      publicRetirements,
    };
  }

  async cancelRetirement(retirementId: string, reason: string): Promise<RetirementEntity> {
    const retirement = await this.getRetirement(retirementId);
    if (!retirement) throw new Error(`Retirement ${retirementId} not found`);

    if (retirement.status === RetirementStatus.COMPLETED) {
      throw new Error('Cannot cancel completed retirement');
    }

    retirement.status = RetirementStatus.CANCELLED;
    retirement.metadata = { ...retirement.metadata, cancellationReason: reason, cancelledAt: new Date() };

    return this.retirementRepo.save(retirement);
  }
}
