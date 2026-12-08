import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan } from 'typeorm';

import { AuditService } from '../audit/audit.service';

import {
  CbamReport,
  CbamReportStatus,
  CbamGoodsCategory,
  CbamEmissionSource,
  CbamEmbeddedEmission,
  CbamEmissionMeasurement,
  CbamSupplierDeclaration,
} from './entities';
import {
  CreateCbamReportDto,
  UpdateCbamReportDto,
  AddMeasurementDto,
  SupplierDeclarationDto,
  CbamReportQueryDto,
  CbamSummaryDto,
} from './dto/cbam-report.dto';
import { CbamInstallation } from './entities/cbam-compliance.entity';

export interface CbamReportListResult {
  items: CbamReport[];
  total: number;
  page: number;
  limit: number;
}

export interface CbamCalculationResult {
  total_co2e_tonnes: number;
  direct_emissions_tonnes: number;
  indirect_emissions_tonnes: number;
  data_quality_share: number;
  measurement_count: number;
}

@Injectable()
export class CbamComplianceService {
  private readonly logger = new Logger(CbamComplianceService.name);

  constructor(
    @InjectRepository(CbamReport)
    private readonly reportRepo: Repository<CbamReport>,
    @InjectRepository(CbamEmissionMeasurement)
    private readonly measurementRepo: Repository<CbamEmissionMeasurement>,
    @InjectRepository(CbamSupplierDeclaration)
    private readonly declarationRepo: Repository<CbamSupplierDeclaration>,
    private readonly auditService: AuditService,
  ) {}

  async createReport(organizationId: string, actorId: string, data: CreateCbamReportDto) {
    const existing = await this.reportRepo.findOne({
      where: {
        organization_id: organizationId,
        report_reference: data.report_reference,
      },
    });
    if (existing) {
      throw new BadRequestException(
        `CBAM report reference ${data.report_reference} already exists`,
      );
    }

    const calc = this.calculateEmbeddedEmissions(
      data.embedded_emissions ?? [],
      data.installations ?? [],
    );

    const report = this.reportRepo.create({
      organization_id: organizationId,
      report_reference: data.report_reference,
      reporting_period: data.reporting_period,
      goods_category: data.goods_category,
      status: CbamReportStatus.DRAFT,
      installations: data.installations ?? [],
      embedded_emissions: data.embedded_emissions ?? [],
      total_co2e_tonnes: calc.total_co2e_tonnes,
      direct_emissions_tonnes: calc.direct_emissions_tonnes,
      indirect_emissions_tonnes: calc.indirect_emissions_tonnes,
      data_quality_share: calc.data_quality_share,
      default_emission_factors_used: this.extractDefaultFactors(
        data.embedded_emissions ?? [],
      ),
    });

    const saved = await this.reportRepo.save(report);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'cbam_report_created',
      resource_type: 'cbam_report',
      resource_id: saved.id,
      metadata: {
        report_reference: data.report_reference,
        reporting_period: data.reporting_period,
        goods_category: data.goods_category,
        total_co2e_tonnes: calc.total_co2e_tonnes,
      },
    });

    return saved;
  }

  async getReport(organizationId: string, reportId: string) {
    const report = await this.reportRepo.findOne({
      where: { id: reportId, organization_id: organizationId },
      relations: ['measurements'],
    });
    if (!report) {
      throw new NotFoundException('CBAM report not found');
    }
    return report;
  }

  async listReports(
    organizationId: string,
    query: CbamReportQueryDto,
  ): Promise<CbamReportListResult> {
    const page = Math.max(1, Number(query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit ?? 20)));
    const skip = (page - 1) * limit;

    const where: any = { organization_id: organizationId };
    if (query.status) where.status = query.status;
    if (query.goods_category) where.goods_category = query.goods_category;
    if (query.reporting_period) where.reporting_period = query.reporting_period;

    const [items, total] = await this.reportRepo.findAndCount({
      where,
      order: { updated_at: 'DESC' },
      skip,
      take: limit,
    });

    return { items, total, page, limit };
  }

  async updateReport(
    organizationId: string,
    reportId: string,
    actorId: string,
    data: UpdateCbamReportDto,
  ) {
    const report = await this.reportRepo.findOne({
      where: { id: reportId, organization_id: organizationId },
    });
    if (!report) {
      throw new NotFoundException('CBAM report not found');
    }

    if (report.status === CbamReportStatus.ACCEPTED) {
      throw new BadRequestException(
        'Cannot update an accepted CBAM report; file a correction instead',
      );
    }

    const embeddings = data.embedded_emissions ?? report.embedded_emissions;
    const installations = data.installations ?? report.installations;
    const calc = this.calculateEmbeddedEmissions(embeddings, installations);

    Object.assign(report, {
      ...data,
      embedded_emissions: embeddings,
      installations,
      total_co2e_tonnes: calc.total_co2e_tonnes,
      direct_emissions_tonnes: calc.direct_emissions_tonnes,
      indirect_emissions_tonnes: calc.indirect_emissions_tonnes,
      data_quality_share: calc.data_quality_share,
      default_emission_factors_used: this.extractDefaultFactors(embeddings),
      updated_at: new Date(),
    });

    const saved = await this.reportRepo.save(report);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'cbam_report_updated',
      resource_type: 'cbam_report',
      resource_id: saved.id,
      metadata: { fields: Object.keys(data) },
    });

    return saved;
  }

  async addMeasurement(
    organizationId: string,
    reportId: string,
    actorId: string,
    data: AddMeasurementDto,
  ) {
    const report = await this.reportRepo.findOne({
      where: { id: reportId, organization_id: organizationId },
    });
    if (!report) {
      throw new NotFoundException('CBAM report not found');
    }

    const co2e = Number((data.quantity * data.emission_factor).toFixed(4));

    const measurement = this.measurementRepo.create({
      organization_id: organizationId,
      report_id: reportId,
      goods_category: data.goods_category,
      source: data.source,
      installation_id: data.installation_id,
      measurement_date: new Date(data.measurement_date),
      quantity: data.quantity,
      unit: data.unit,
      emission_factor: data.emission_factor,
      co2e_tonnes: co2e,
      default_value_used: data.default_value_used ?? false,
      measured_value_used: data.measured_value_used ?? false,
      measurement_method: data.measurement_method,
      supporting_documents: data.supporting_documents ?? [],
    });

    const saved = await this.measurementRepo.save(measurement);

    // Recompute report totals from all measurements
    const all = await this.measurementRepo.find({
      where: { report_id: reportId, organization_id: organizationId },
    });
    const direct = all
      .filter((m) => m.source === CbamEmissionSource.DIRECT)
      .reduce((sum, m) => sum + Number(m.co2e_tonnes), 0);
    const indirect = all
      .filter((m) => m.source === CbamEmissionSource.INDIRECT)
      .reduce((sum, m) => sum + Number(m.co2e_tonnes), 0);
    const total = direct + indirect;
    const measuredCount = all.filter((m) => m.measured_value_used).length;
    const dataQuality =
      all.length > 0 ? Math.round((measuredCount / all.length) * 100) : 0;

    report.total_co2e_tonnes = total;
    report.direct_emissions_tonnes = direct;
    report.indirect_emissions_tonnes = indirect;
    report.data_quality_share = dataQuality;
    await this.reportRepo.save(report);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'cbam_measurement_added',
      resource_type: 'cbam_report',
      resource_id: reportId,
      metadata: { installation_id: data.installation_id, co2e_tonnes: co2e },
    });

    return { measurement: saved, report_totals: { total, direct, indirect, data_quality_share: dataQuality } };
  }

  async listMeasurements(organizationId: string, reportId: string) {
    return this.measurementRepo.find({
      where: { report_id: reportId, organization_id: organizationId },
      order: { measurement_date: 'DESC' },
    });
  }

  async createSupplierDeclaration(
    organizationId: string,
    actorId: string,
    data: SupplierDeclarationDto,
  ) {
    const declaration = this.declarationRepo.create({
      organization_id: organizationId,
      supplier_id: data.supplier_id,
      supplier_name: data.supplier_name,
      goods_category: data.goods_category,
      embedded_emissions_tonnes_per_tonne: data.embedded_emissions_tonnes_per_tonne,
      unit: data.unit,
      declaration_reference: data.declaration_reference,
      valid_from: new Date(data.valid_from),
      valid_until: data.valid_until ? new Date(data.valid_until) : null,
      supporting_documents: data.supporting_documents ?? [],
      active: true,
    });

    const saved = await this.declarationRepo.save(declaration);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'cbam_supplier_declaration_created',
      resource_type: 'cbam_supplier_declaration',
      resource_id: saved.id,
      metadata: { supplier_name: data.supplier_name, goods_category: data.goods_category },
    });

    return saved;
  }

  async listSupplierDeclarations(organizationId: string, goodsCategory?: CbamGoodsCategory | string) {
    const where: any = { organization_id: organizationId, active: true };
    if (goodsCategory) where.goods_category = goodsCategory;
    return this.declarationRepo.find({ where, order: { created_at: 'DESC' } });
  }

  async submitReport(organizationId: string, reportId: string, actorId: string) {
    const report = await this.reportRepo.findOne({
      where: { id: reportId, organization_id: organizationId },
    });
    if (!report) {
      throw new NotFoundException('CBAM report not found');
    }
    if (report.status !== CbamReportStatus.DRAFT) {
      throw new BadRequestException('Only draft reports can be submitted');
    }
    if (!report.embedded_emissions || report.embedded_emissions.length === 0) {
      throw new BadRequestException('Cannot submit a report without embedded emissions data');
    }

    const submissionId = `CBAM-${report.reporting_period}-${report.goods_category.toUpperCase()}-${Date.now().toString(36)}`;
    report.status = CbamReportStatus.SUBMITTED;
    report.submission_id = submissionId;
    report.submitted_at = new Date();
    const saved = await this.reportRepo.save(report);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'cbam_report_submitted',
      resource_type: 'cbam_report',
      resource_id: saved.id,
      metadata: { submission_id: submissionId, total_co2e_tonnes: saved.total_co2e_tonnes },
    });

    return saved;
  }

  async acceptReport(organizationId: string, reportId: string, actorId: string) {
    const report = await this.reportRepo.findOne({
      where: { id: reportId, organization_id: organizationId },
    });
    if (!report) {
      throw new NotFoundException('CBAM report not found');
    }
    if (report.status !== CbamReportStatus.SUBMITTED) {
      throw new BadRequestException('Only submitted reports can be accepted');
    }
    report.status = CbamReportStatus.ACCEPTED;
    report.accepted_at = new Date();
    const saved = await this.reportRepo.save(report);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'cbam_report_accepted',
      resource_type: 'cbam_report',
      resource_id: saved.id,
      metadata: { submission_id: report.submission_id },
    });

    return saved;
  }

  async rejectReport(
    organizationId: string,
    reportId: string,
    actorId: string,
    reason: string,
  ) {
    const report = await this.reportRepo.findOne({
      where: { id: reportId, organization_id: organizationId },
    });
    if (!report) {
      throw new NotFoundException('CBAM report not found');
    }
    if (report.status !== CbamReportStatus.SUBMITTED) {
      throw new BadRequestException('Only submitted reports can be rejected');
    }
    report.status = CbamReportStatus.REJECTED;
    report.rejection_reason = reason;
    const saved = await this.reportRepo.save(report);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: actorId,
      action: 'cbam_report_rejected',
      resource_type: 'cbam_report',
      resource_id: saved.id,
      metadata: { rejection_reason: reason },
    });

    return saved;
  }

  async getSummary(organizationId: string): Promise<CbamSummaryDto> {
    const reports = await this.reportRepo.find({
      where: { organization_id: organizationId },
    });

    const by_status: Record<string, number> = {};
    const by_category: Record<string, number> = {};
    let total_co2e = 0;
    let pending = 0;
    let accepted = 0;
    let rejected = 0;

    for (const r of reports) {
      by_status[r.status] = (by_status[r.status] || 0) + 1;
      by_category[r.goods_category] = (by_category[r.goods_category] || 0) + 1;
      total_co2e += Number(r.total_co2e_tonnes);
      if (r.status === CbamReportStatus.DRAFT) pending++;
      if (r.status === CbamReportStatus.ACCEPTED) accepted++;
      if (r.status === CbamReportStatus.REJECTED) rejected++;
    }

    return {
      total_reports: reports.length,
      by_status,
      by_category,
      total_co2e_tonnes: total_co2e,
      pending_submission: pending,
      accepted,
      rejected,
    };
  }

  private calculateEmbeddedEmissions(
    emissions: CbamEmbeddedEmission[],
    installations: CbamInstallation[],
  ): CbamCalculationResult {
    let total = 0;
    let direct = 0;
    let indirect = 0;
    let measured = 0;

    for (const e of emissions) {
      total += Number(e.co2e_tonnes);
      if (e.source === CbamEmissionSource.DIRECT) direct += Number(e.co2e_tonnes);
      if (e.source === CbamEmissionSource.INDIRECT) indirect += Number(e.co2e_tonnes);
      if (e.measured_value_used) measured++;
    }

    const dataQuality =
      emissions.length > 0 ? Math.round((measured / emissions.length) * 100) : 0;

    return {
      total_co2e_tonnes: total,
      direct_emissions_tonnes: direct,
      indirect_emissions_tonnes: indirect,
      data_quality_share: dataQuality,
      measurement_count: emissions.length,
    };
  }

  private extractDefaultFactors(emissions: CbamEmbeddedEmission[]): Record<string, number> {
    const factors: Record<string, number> = {};
    for (const e of emissions) {
      if (e.default_value_used) {
        factors[e.activity] = e.emission_factor;
      }
    }
    return factors;
  }
}
