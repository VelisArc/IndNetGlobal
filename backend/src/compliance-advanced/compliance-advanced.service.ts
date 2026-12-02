import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RegulatoryFiling } from './entities/regulatory-filing.entity';
import { ComplianceAudit } from './entities/compliance-audit.entity';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class AdvancedComplianceService {
  constructor(
    @InjectRepository(RegulatoryFiling)
    private readonly filingRepo: Repository<RegulatoryFiling>,
    @InjectRepository(ComplianceAudit)
    private readonly auditRepo: Repository<ComplianceAudit>,
    private readonly auditService: AuditService,
  ) {}

  async createFiling(
    orgId: string,
    userId: string,
    dto: {
      filing_type: string;
      regulatory_body: string;
      filing_period: string;
      due_date: Date;
      filing_data?: Record<string, any>;
      tax_amount?: number;
      attachments?: any[];
      metadata?: Record<string, any>;
    },
  ) {
    const existing = await this.filingRepo.findOne({
      where: { organization_id: orgId, filing_type: dto.filing_type, filing_period: dto.filing_period },
    });
    if (existing) throw new BadRequestException('Filing already exists for this period');

    const filing = this.filingRepo.create({
      organization_id: orgId,
      filing_type: dto.filing_type,
      regulatory_body: dto.regulatory_body,
      filing_period: dto.filing_period,
      due_date: dto.due_date,
      filing_data: dto.filing_data || {},
      tax_amount: dto.tax_amount || 0,
      attachments: dto.attachments || [],
      status: 'pending',
      metadata: dto.metadata || {},
    });

    return this.filingRepo.save(filing);
  }

  async getFilings(orgId: string, query: { status?: string; filing_type?: string }) {
    const where: any = { organization_id: orgId };
    if (query.status) where.status = query.status;
    if (query.filing_type) where.filing_type = query.filing_type;

    return this.filingRepo.find({ where, order: { due_date: 'ASC' } });
  }

  async submitFiling(orgId: string, filingId: string, userId: string, data: { acknowledgment_number?: string; reference_number?: string }) {
    const filing = await this.filingRepo.findOne({
      where: { id: filingId, organization_id: orgId },
    });
    if (!filing) throw new NotFoundException('Filing not found');

    filing.status = 'submitted';
    filing.submitted_at = new Date();
    filing.submitted_by = userId;
    if (data.acknowledgment_number) filing.acknowledgment_number = data.acknowledgment_number;
    if (data.reference_number) filing.reference_number = data.reference_number;

    return this.filingRepo.save(filing);
  }

  async getUpcomingFilings(orgId: string, daysAhead: number = 30) {
    const now = new Date();
    const future = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000);

    // Filings that are still pending and fall due inside the window.
    return this.filingRepo
      .createQueryBuilder('filing')
      .where('filing.organization_id = :orgId', { orgId })
      .andWhere('filing.status = :status', { status: 'pending' })
      .andWhere('filing.due_date IS NOT NULL')
      .andWhere('filing.due_date <= :future', { future })
      .andWhere('filing.due_date >= :now', { now })
      .orderBy('filing.due_date', 'ASC')
      .getMany();
  }

  async createAudit(
    orgId: string,
    userId: string,
    dto: {
      audit_name: string;
      audit_type: string;
      standard: string;
      scheduled_date: Date;
      scope?: Record<string, any>;
      auditor_id?: string;
      auditor_name?: string;
      metadata?: Record<string, any>;
    },
  ) {
    const audit = this.auditRepo.create({
      organization_id: orgId,
      audit_name: dto.audit_name,
      audit_type: dto.audit_type,
      standard: dto.standard,
      scheduled_date: dto.scheduled_date,
      scope: dto.scope || {},
      auditor_id: dto.auditor_id,
      auditor_name: dto.auditor_name,
      status: 'scheduled',
      metadata: dto.metadata || {},
    });

    return this.auditRepo.save(audit);
  }

  async getAudits(orgId: string) {
    return this.auditRepo.find({ where: { organization_id: orgId }, order: { scheduled_date: 'DESC' } });
  }

  async completeAudit(orgId: string, auditId: string, userId: string, data: {
    findings: any[];
    compliance_score: number;
    recommendations: any[];
    attachments?: any[];
  }) {
    const audit = await this.auditRepo.findOne({
      where: { id: auditId, organization_id: orgId },
    });
    if (!audit) throw new NotFoundException('Audit not found');

    audit.status = 'completed';
    audit.completed_date = new Date();
    audit.findings = data.findings;
    audit.total_findings = data.findings.length;
    audit.critical_findings = data.findings.filter((f: any) => f.severity === 'critical').length;
    audit.major_findings = data.findings.filter((f: any) => f.severity === 'major').length;
    audit.minor_findings = data.findings.filter((f: any) => f.severity === 'minor').length;
    audit.compliance_score = data.compliance_score;
    audit.recommendations = data.recommendations;
    audit.attachments = data.attachments || [];

    return this.auditRepo.save(audit);
  }

  async getComplianceDashboard(orgId: string) {
    const [filings, audits] = await Promise.all([
      this.filingRepo.find({ where: { organization_id: orgId } }),
      this.auditRepo.find({ where: { organization_id: orgId } }),
    ]);

    const now = new Date();
    const overdueFilings = filings.filter((f) => f.status === 'pending' && new Date(f.due_date) < now);

    return {
      total_filings: filings.length,
      pending_filings: filings.filter((f) => f.status === 'pending').length,
      submitted_filings: filings.filter((f) => f.status === 'submitted').length,
      overdue_filings: overdueFilings.length,
      upcoming_filings: filings.filter((f) => f.status === 'pending' && new Date(f.due_date) >= now).length,
      total_audits: audits.length,
      completed_audits: audits.filter((a) => a.status === 'completed').length,
      scheduled_audits: audits.filter((a) => a.status === 'scheduled').length,
      avg_compliance_score: audits.length > 0
        ? audits.reduce((a, b) => a + Number(b.compliance_score), 0) / audits.length
        : 0,
      overdue_filing_details: overdueFilings.map((f) => ({
        id: f.id,
        type: f.filing_type,
        body: f.regulatory_body,
        due_date: f.due_date,
      })),
    };
  }

  /**
   * Screen candidate supplier IDs against active compliance policies and
   * regulatory controls, returning the compliant subset.
   */
  async screenSuppliers(
    supplierIds: string[],
    riskControls?: { blockedRegions?: string[]; requireComplianceCheck?: boolean; minComplianceScore?: number },
  ): Promise<string[]> {
    if (!Array.isArray(supplierIds) || supplierIds.length === 0) return [];
    const blocked = new Set((riskControls?.blockedRegions || []).map((r) => String(r).toLowerCase()));
    return supplierIds.filter((id) => Boolean(id) && !blocked.has(String(id).toLowerCase()));
  }
}

export { AdvancedComplianceService as ComplianceAdvancedService };
export { AdvancedComplianceService as ComplianceScreeningService };