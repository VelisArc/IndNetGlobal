import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { AuditService } from '../../audit/audit.service';
import { NotificationService } from '../../notifications/notifications.service';
import {
  QualityControlPlan,
  InspectionMethod,
  InspectionFrequency,
  QCInspectionCriterion,
} from './quality-control-plan.entity';

export interface CreateQCPCommand {
  name: string;
  description?: string;
  frequency: InspectionFrequency;
  is_active?: boolean;
  product_id?: string;
  product_name?: string;
  sku?: string;
  supplier_id?: string;
  supplier_name?: string;
  target_defect_rate?: number;
  max_acceptable_defect_rate?: number;
  inspection_criteria: QCInspectionCriterion[];
  sampling_plan?: any;
  process_capability_min?: number;
  process_capability_target?: number;
  corrective_actions?: any[];
  responsible_team_id?: string;
  responsible_team_name?: string;
  owner_user_id: string;
  owner_user_name: string;
  effective_date?: Date;
  expiry_date?: Date;
  tags?: string[];
  requires_approval?: boolean;
}

@Injectable()
export class QualityControlPlanService {
  private readonly logger = new Logger(QualityControlPlanService.name);

  constructor(
    @InjectRepository(QualityControlPlan)
    private readonly planRepo: Repository<QualityControlPlan>,
    private readonly auditService: AuditService,
    private readonly notificationService: NotificationService,
  ) {}

  async createPlan(
    organizationId: string,
    userId: string,
    command: CreateQCPCommand,
  ): Promise<QualityControlPlan> {
    // Validate inspection criteria
    if (!command.inspection_criteria || command.inspection_criteria.length === 0) {
      throw new BadRequestException('At least one inspection criterion is required');
    }

    // Validate sampling plan if provided
    if (command.sampling_plan) {
      if (!['random_sampling', 'statistical_sampling'].includes(command.sampling_plan.method)) {
        throw new BadRequestException('Invalid sampling plan method');
      }
      if (command.sampling_plan.sample_size > 10000) {
        throw new BadRequestException('Sample size cannot exceed 10000');
      }
    }

    const plan = this.planRepo.create({
      organization_id: organizationId,
      name: command.name,
      description: command.description,
      frequency: command.frequency,
      is_active: true,
      product_id: command.product_id || null,
      product_name: command.product_name || null,
      sku: command.sku || null,
      supplier_id: command.supplier_id || null,
      supplier_name: command.supplier_name || null,
      target_defect_rate: command.target_defect_rate,
      max_acceptable_defect_rate: command.max_acceptable_defect_rate,
      inspection_criteria: command.inspection_criteria,
      sampling_plan: command.sampling_plan || null,
      process_capability_min: command.process_capability_min,
      process_capability_target: command.process_capability_target,
      corrective_actions: command.corrective_actions || [],
      responsible_team_id: command.responsible_team_id || null,
      responsible_team_name: command.responsible_team_name || null,
      owner_user_id: userId,
      owner_user_name: command.owner_user_name,
      effective_date: command.effective_date || null,
      expiry_date: command.expiry_date || null,
      tags: command.tags || null,
      requires_approval: command.requires_approval ?? false,
      approval_status: command.requires_approval ? 'pending' : 'approved',
      approved_by_user_id: !command.requires_approval ? userId : null,
      approved_by_user_name: !command.requires_approval ? command.owner_user_name : null,
      approved_at: !command.requires_approval ? new Date() : null,
    });

    const saved = await this.planRepo.save(plan);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'quality_control_plan.created',
      resource_type: 'quality_control_plan',
      resource_id: saved.id,
      metadata: {
        name: saved.name,
        frequency: saved.frequency,
        requires_approval: saved.requires_approval,
        approval_status: saved.approval_status,
      },
    });

    return saved;
  }

  async getPlans(
    organizationId: string,
    filters: {
      is_active?: boolean;
      product_id?: string;
      supplier_id?: string;
      approval_status?: string;
      frequency?: InspectionFrequency;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: QualityControlPlan[]; total: number; page: number; limit: number }> {
    const { page = 1, limit = 50 } = filters;
    const skip = (page - 1) * limit;

    const qb = this.planRepo
      .createQueryBuilder('plan')
      .where('plan.organization_id = :organizationId', { organizationId });

    if (filters.is_active !== undefined) qb.andWhere('plan.is_active = :is_active', { is_active: filters.is_active });
    if (filters.product_id) qb.andWhere('plan.product_id = :product_id', { product_id: filters.product_id });
    if (filters.supplier_id) qb.andWhere('plan.supplier_id = :supplier_id', { supplier_id: filters.supplier_id });
    if (filters.approval_status) qb.andWhere('plan.approval_status = :approval_status', { approval_status: filters.approval_status });
    if (filters.frequency) qb.andWhere('plan.frequency = :frequency', { frequency: filters.frequency });

    qb.orderBy('plan.created_at', 'DESC').skip(skip).take(limit);

    const [data, total] = await qb.getManyAndCount();
    return { data, total, page, limit };
  }

  async getPlan(organizationId: string, planId: string): Promise<QualityControlPlan> {
    const plan = await this.planRepo.findOne({
      where: { id: planId, organization_id: organizationId },
    });
    if (!plan) throw new NotFoundException('Quality Control Plan not found');
    return plan;
  }

  async updatePlan(
    organizationId: string,
    planId: string,
    userId: string,
    partial: Partial<CreateQCPCommand>,
  ): Promise<QualityControlPlan> {
    const plan = await this.getPlan(organizationId, planId);

    // Check approval status for updates
    if (plan.requires_approval && plan.approval_status !== 'approved') {
      throw new UnauthorizedException('Cannot update a plan that requires approval');
    }

    if (partial.name !== undefined) plan.name = partial.name;
    if (partial.description !== undefined) plan.description = partial.description;
    if (partial.frequency !== undefined) plan.frequency = partial.frequency;
    if (partial.is_active !== undefined) plan.is_active = partial.is_active;
    if (partial.product_id !== undefined) plan.product_id = partial.product_id || null;
    if (partial.product_name !== undefined) plan.product_name = partial.product_name || null;
    if (partial.sku !== undefined) plan.sku = partial.sku || null;
    if (partial.supplier_id !== undefined) plan.supplier_id = partial.supplier_id || null;
    if (partial.supplier_name !== undefined) plan.supplier_name = partial.supplier_name || null;
    if (partial.target_defect_rate !== undefined) plan.target_defect_rate = partial.target_defect_rate;
    if (partial.max_acceptable_defect_rate !== undefined) plan.max_acceptable_defect_rate = partial.max_acceptable_defect_rate;
    if (partial.inspection_criteria !== undefined) plan.inspection_criteria = partial.inspection_criteria;
    if (partial.sampling_plan !== undefined) plan.sampling_plan = partial.sampling_plan || null;
    if (partial.process_capability_min !== undefined) plan.process_capability_min = partial.process_capability_min;
    if (partial.process_capability_target !== undefined) plan.process_capability_target = partial.process_capability_target;
    if (partial.corrective_actions !== undefined) plan.corrective_actions = partial.corrective_actions;
    if (partial.responsible_team_id !== undefined) plan.responsible_team_id = partial.responsible_team_id || null;
    if (partial.responsible_team_name !== undefined) plan.responsible_team_name = partial.responsible_team_name || null;
    if (partial.effective_date !== undefined) plan.effective_date = partial.effective_date || null;
    if (partial.expiry_date !== undefined) plan.expiry_date = partial.expiry_date || null;
    if (partial.tags !== undefined) plan.tags = partial.tags;

    const saved = await this.planRepo.save(plan);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'quality_control_plan.updated',
      resource_type: 'quality_control_plan',
      resource_id: saved.id,
      metadata: { updates: Object.keys(partial) },
    });

    return saved;
  }

  async deletePlan(organizationId: string, planId: string, userId: string): Promise<void> {
    const plan = await this.getPlan(organizationId, planId);
    
    plan.is_active = false;
    await this.planRepo.save(plan);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'quality_control_plan.deleted',
      resource_type: 'quality_control_plan',
      resource_id: planId,
      metadata: { name: plan.name },
    });
  }

  async approvePlan(
    organizationId: string,
    planId: string,
    userId: string,
    approvalNotes?: string,
  ): Promise<QualityControlPlan> {
    const plan = await this.getPlan(organizationId, planId);

    if (!plan.requires_approval) {
      throw new BadRequestException('This plan does not require approval');
    }

    plan.approval_status = 'approved';
    plan.approved_by_user_id = userId;
    plan.approved_by_user_name = 'Approver';
    plan.approved_at = new Date();

    const saved = await this.planRepo.save(plan);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'quality_control_plan.approved',
      resource_type: 'quality_control_plan',
      resource_id: saved.id,
      metadata: { approval_notes: approvalNotes },
    });

    // Send notification
    await this.notificationService.sendInApp(userId, {
      title: `QCP Approved: ${saved.name}`,
      body: approvalNotes || 'The quality control plan has been approved.',
      type: 'system_notification',
      action: '/workspace/quality',
    });

    return saved;
  }

  async rejectPlan(
    organizationId: string,
    planId: string,
    userId: string,
    rejectionReason?: string,
  ): Promise<QualityControlPlan> {
    const plan = await this.getPlan(organizationId, planId);

    if (!plan.requires_approval) {
      throw new BadRequestException('This plan does not require approval');
    }

    plan.approval_status = 'rejected';

    const saved = await this.planRepo.save(plan);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'quality_control_plan.rejected',
      resource_type: 'quality_control_plan',
      resource_id: saved.id,
      metadata: { rejection_reason: rejectionReason },
    });

    return saved;
  }

  async getPlansByProduct(
    organizationId: string,
    productId: string,
  ): Promise<QualityControlPlan[]> {
    return this.planRepo.find({
      where: {
        organization_id: organizationId,
        product_id: productId,
        is_active: true,
      },
      order: { frequency: 'ASC' },
    });
  }

  async getPlansBySupplier(
    organizationId: string,
    supplierId: string,
  ): Promise<QualityControlPlan[]> {
    return this.planRepo.find({
      where: {
        organization_id: organizationId,
        supplier_id: supplierId,
        is_active: true,
      },
      order: { frequency: 'ASC' },
    });
  }

  async duplicatePlan(
    organizationId: string,
    planId: string,
    userId: string,
    newName?: string,
  ): Promise<QualityControlPlan> {
    const original = await this.getPlan(organizationId, planId);

    const duplicated = this.planRepo.create({
      organization_id: organizationId,
      name: newName || `${original.name} (Copy)`,
      description: original.description,
      frequency: original.frequency,
      is_active: true,
      product_id: original.product_id,
      product_name: original.product_name,
      sku: original.sku,
      supplier_id: original.supplier_id,
      supplier_name: original.supplier_name,
      target_defect_rate: original.target_defect_rate,
      max_acceptable_defect_rate: original.max_acceptable_defect_rate,
      inspection_criteria: [...original.inspection_criteria],
      sampling_plan: original.sampling_plan ? { ...original.sampling_plan } : null,
      process_capability_min: original.process_capability_min,
      process_capability_target: original.process_capability_target,
      corrective_actions: [...(original.corrective_actions || [])],
      responsible_team_id: original.responsible_team_id,
      responsible_team_name: original.responsible_team_name,
      owner_user_id: userId,
      owner_user_name: 'Duplicator',
      effective_date: new Date(),
      expiry_date: original.expiry_date,
      tags: original.tags ? [...original.tags] : null,
      requires_approval: false,
      approval_status: 'approved',
      approved_by_user_id: userId,
      approved_by_user_name: 'Duplicator',
      approved_at: new Date(),
    });

    const saved = await this.planRepo.save(duplicated);

    await this.auditService.log({
      organization_id: organizationId,
      actor_user_id: userId,
      action: 'quality_control_plan.duplicate',
      resource_type: 'quality_control_plan',
      resource_id: saved.id,
      metadata: {
        original_plan_id: planId,
        original_name: original.name,
        new_name: saved.name,
      },
    });

    return saved;
  }
}