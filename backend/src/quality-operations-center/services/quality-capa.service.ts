import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QualityCapa } from '../entities/quality-capa.entity';
import { CreateCapaDto } from '../dto/create-capa.dto';
import { AuditService } from '../../audit/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import { requireString } from '../../utils/validation.util';

@Injectable()
export class QualityCapaService {
  private readonly logger = new Logger(QualityCapaService.name);

  constructor(
    @InjectRepository(QualityCapa)
    private readonly capaRepo: Repository<QualityCapa>,
    private readonly auditService: AuditService,
    private readonly webhooks: WebhooksService,
  ) {}

  async create(
    organizationId: string,
    user: any,
    dto: CreateCapaDto,
  ): Promise<QualityCapa> {
    const title = requireString(dto.title, 'title', { min: 1, max: 300 });

    const capaNumber = `CAPA-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-5)}`;

    const capa = this.capaRepo.create({
      organization_id: organizationId,
      capa_number: capaNumber,
      title,
      description: dto.description || '',
      ncr_id: dto.ncr_id || '',
      ncr_number: dto.ncr_number || '',
      status: dto.status || 'open',
      priority: dto.priority || 'medium',
      root_cause_analysis: dto.root_cause_analysis || '',
      corrective_action: dto.corrective_action || '',
      long_term_corrective_action: dto.long_term_corrective_action || '',
      implementation_steps: dto.implementation_steps || [],
      target_completion_date: dto.target_completion_date || null,
      estimated_cost: dto.estimated_cost || 0,
      currency: dto.currency || 'USD',
      assigned_to: {},
    });

    const saved = await this.capaRepo.save(capa);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.capa_create',
      resource_type: 'quality_capa',
      resource_id: saved.id,
      metadata: { capa_number: saved.capa_number, title: saved.title },
    });

    await this.webhooks.dispatchEvent(organizationId, 'quality.capa_created', {
      capa_id: saved.id,
      capa_number: saved.capa_number,
      title: saved.title,
      priority: saved.priority,
    });

    return saved;
  }

  async findAll(
    organizationId: string,
    filters: { status?: string; priority?: string; owner_id?: string } = {},
  ): Promise<QualityCapa[]> {
    const qb = this.capaRepo
      .createQueryBuilder('qc')
      .where('qc.organization_id = :orgId', { orgId: organizationId });

    if (filters.status) {
      qb.andWhere('qc.status = :status', { status: filters.status });
    }
    if (filters.priority) {
      qb.andWhere('qc.priority = :priority', { priority: filters.priority });
    }
    if (filters.owner_id) {
      qb.andWhere('CAST(qc.assigned_to AS TEXT) LIKE :owner_id', {
        owner_id: `%${filters.owner_id}%`,
      });
    }

    return qb.orderBy('qc.created_at', 'DESC').take(100).getMany();
  }

  async findOne(organizationId: string, id: string): Promise<QualityCapa> {
    const capa = await this.capaRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!capa) {
      throw new NotFoundException('CAPA not found');
    }

    return capa;
  }

  async update(
    organizationId: string,
    user: any,
    id: string,
    dto: Partial<CreateCapaDto>,
  ): Promise<QualityCapa> {
    const capa = await this.capaRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!capa) {
      throw new NotFoundException('CAPA not found');
    }

    if (dto.title) capa.title = dto.title;
    if (dto.description !== undefined) capa.description = dto.description;
    if (dto.status) capa.status = dto.status;
    if (dto.priority) capa.priority = dto.priority;
    if (dto.root_cause_analysis !== undefined) capa.root_cause_analysis = dto.root_cause_analysis;
    if (dto.corrective_action !== undefined) capa.corrective_action = dto.corrective_action;
    if (dto.preventive_action !== undefined) capa.preventive_action = dto.preventive_action;
    if (dto.target_completion_date) capa.target_completion_date = dto.target_completion_date;
    if (dto.estimated_cost !== undefined) capa.estimated_cost = dto.estimated_cost;
    if (dto.currency) capa.currency = dto.currency;

    const saved = await this.capaRepo.save(capa);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.capa_update',
      resource_type: 'quality_capa',
      resource_id: saved.id,
    });

    return saved;
  }

  async addImplementationStep(
    organizationId: string,
    id: string,
    user: any,
    step: string,
    assigned_to?: string,
    due_date?: Date,
  ): Promise<QualityCapa> {
    const capa = await this.capaRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!capa) {
      throw new NotFoundException('CAPA not found');
    }

    const steps = (capa.implementation_steps as unknown[]) || [];
    steps.push({
      step,
      assigned_to,
      due_date,
      completed: false,
      created_at: new Date(),
    });

    capa.implementation_steps = steps as any;
    const saved = await this.capaRepo.save(capa);

    return saved;
  }

  async completeStep(
    organizationId: string,
    id: string,
    user: any,
    stepIndex: number,
  ): Promise<QualityCapa> {
    const capa = await this.capaRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!capa) {
      throw new NotFoundException('CAPA not found');
    }

    const steps = (capa.implementation_steps as unknown[]) || [];
    if (stepIndex >= 0 && stepIndex < steps.length) {
      (steps[stepIndex] as any).completed = true;
      (steps[stepIndex] as any).completed_at = new Date();
    }

    capa.implementation_steps = steps as any;
    const saved = await this.capaRepo.save(capa);

    return saved;
  }

  async close(
    organizationId: string,
    id: string,
    user: any,
    verification_notes?: string,
  ): Promise<QualityCapa> {
    const capa = await this.capaRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!capa) {
      throw new NotFoundException('CAPA not found');
    }

    if (capa.status !== 'open' && capa.status !== 'investigating' && capa.status !== 'verification') {
      throw new BadRequestException('Cannot close a CAPA that is not in an active state');
    }

    capa.status = 'closed';
    capa.closed_at = new Date();

    const saved = await this.capaRepo.save(capa);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: user.id,
      action: 'quality.capa_close',
      resource_type: 'quality_capa',
      resource_id: saved.id,
      metadata: { verification_notes: verification_notes || '' },
    });

    await this.webhooks.dispatchEvent(organizationId, 'quality.capa_closed', {
      capa_id: saved.id,
      capa_number: saved.capa_number,
      title: saved.title,
    });

    return saved;
  }

  async getSummary(organizationId: string): Promise<{
    total_capas: number;
    by_status: Record<string, number>;
    by_priority: Record<string, number>;
    open_days_avg: number;
  }> {
    const capas = await this.capaRepo.find({
      where: { organization_id: organizationId },
    });

    const byStatus: Record<string, number> = {};
    const byPriority: Record<string, number> = {};
    let totalOpenDays = 0;
    let openCount = 0;

    for (const capa of capas) {
      byStatus[capa.status] = (byStatus[capa.status] || 0) + 1;
      byPriority[capa.priority] = (byPriority[capa.priority] || 0) + 1;

      if (capa.status !== 'closed' && capa.status !== 'cancelled') {
        const daysOpen = Math.floor(
          (new Date().getTime() - new Date(capa.created_at).getTime()) / (1000 * 60 * 60 * 24),
        );
        totalOpenDays += daysOpen;
        openCount++;
      }
    }

    return {
      total_capas: capas.length,
      by_status: byStatus,
      by_priority: byPriority,
      open_days_avg: openCount > 0 ? Math.round(totalOpenDays / openCount) : 0,
    };
  }

  async delete(organizationId: string, id: string): Promise<void> {
    const capa = await this.capaRepo.findOne({
      where: { id, organization_id: organizationId },
    });

    if (!capa) {
      throw new NotFoundException('CAPA not found');
    }

    await this.capaRepo.remove(capa);

    await this.auditService.log({
      organization_id: organizationId,
      action: 'quality.capa_delete',
      resource_type: 'quality_capa',
      resource_id: id,
    });
  }
}