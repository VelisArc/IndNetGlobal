import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In, LessThan, MoreThan } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  CustomerHealth,
  CustomerHealthScore,
  CustomerSuccessStage,
  SuccessTask,
  SuccessTaskStatus,
  HealthCheck,
  HealthCheckType,
} from './entities';
import { Customer } from './entities/customer.entity';

export interface UpdateHealthDto {
  customer_id: string;
  customer_name?: string;
  health_score?: CustomerHealthScore;
  score_value?: number;
  stage?: CustomerSuccessStage;
  arr?: number;
  mrr?: number;
  ltv?: number;
  churn_probability?: number;
  csm_id?: string;
  csm_name?: string;
  health_factors?: Record<string, any>;
  risk_factors?: string[];
  opportunities?: string[];
  next_contact_date?: Date;
}

export interface CreateTaskDto {
  customer_id: string;
  customer_name?: string;
  title: string;
  description?: string;
  task_type?: string;
  priority?: string;
  assigned_to?: string;
  assigned_to_name?: string;
  due_date?: Date;
}

export interface UpdateTaskDto {
  title?: string;
  description?: string;
  task_type?: string;
  status?: SuccessTaskStatus;
  priority?: string;
  assigned_to?: string;
  assigned_to_name?: string;
  due_date?: Date;
  completion_notes?: string;
}

export interface CreateHealthCheckDto {
  customer_id: string;
  customer_name?: string;
  check_type: HealthCheckType;
  score: number;
  max_score?: number;
  responses?: Record<string, any>;
  notes?: string;
  conducted_by?: string;
  conducted_by_name?: string;
  check_date?: Date;
}

export interface HealthListQuery {
  page?: number;
  limit?: number;
  health_score?: CustomerHealthScore;
  stage?: CustomerSuccessStage;
  search?: string;
  csm_id?: string;
}

export interface TaskListQuery {
  page?: number;
  limit?: number;
  status?: SuccessTaskStatus;
  priority?: string;
  customer_id?: string;
  assigned_to?: string;
  overdue_only?: boolean;
}

export interface CustomerSuccessStats {
  total_customers: number;
  healthy_count: number;
  at_risk_count: number;
  churn_risk_count: number;
  critical_count: number;
  total_arr: number;
  total_mrr: number;
  avg_health_score: number;
  overdue_tasks: number;
  pending_tasks: number;
  total_health_checks: number;
}

@Injectable()
export class CustomerSuccessService {
  private readonly logger = new Logger(CustomerSuccessService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    @InjectRepository(CustomerHealth)
    private readonly healthRepo: Repository<CustomerHealth>,
    @InjectRepository(SuccessTask)
    private readonly taskRepo: Repository<SuccessTask>,
    @InjectRepository(HealthCheck)
    private readonly healthCheckRepo: Repository<HealthCheck>,
    private readonly auditService: AuditService,
  ) {}

  // ============================================================
  // Customer Health
  // ============================================================

  async upsertCustomerHealth(
    orgId: string,
    dto: UpdateHealthDto,
    actorId?: string,
  ): Promise<CustomerHealth> {
    const existing = await this.healthRepo.findOne({
      where: { organization_id: orgId, customer_id: dto.customer_id },
    });

    if (existing) {
      const allowed: Array<keyof UpdateHealthDto> = [
        'customer_name', 'health_score', 'score_value', 'stage', 'arr',
        'mrr', 'ltv', 'churn_probability', 'csm_id', 'csm_name',
        'health_factors', 'risk_factors', 'opportunities', 'next_contact_date',
      ];
      for (const key of allowed) {
        if (dto[key] !== undefined) (existing as any)[key] = dto[key];
      }
      existing.updated_at = new Date();
      const saved = await this.healthRepo.save(existing);

      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actorId,
        action: 'cs.health.update',
        resource_type: 'customer_health',
        resource_id: saved.id,
        metadata: { customer_id: dto.customer_id, health_score: dto.health_score },
      });

      return saved;
    }

    const health = this.healthRepo.create({
      ...dto,
      organization_id: orgId,
      health_score: dto.health_score || CustomerHealthScore.HEALTHY,
      score_value: dto.score_value || 100,
      stage: dto.stage || CustomerSuccessStage.ONBOARDING,
      arr: dto.arr || 0,
      mrr: dto.mrr || 0,
      ltv: dto.ltv || 0,
      churn_probability: dto.churn_probability || 0,
      health_factors: dto.health_factors || {},
      risk_factors: dto.risk_factors || [],
      opportunities: dto.opportunities || [],
      metadata: {},
    } as any);

    const saved: CustomerHealth = await this.healthRepo.save(health) as unknown as CustomerHealth;

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'cs.health.create',
      resource_type: 'customer_health',
      resource_id: saved.id,
      metadata: { customer_id: dto.customer_id, health_score: dto.health_score },
    });

    return saved;
  }

  async getCustomerHealth(
    orgId: string,
    customerId: string,
  ): Promise<CustomerHealth> {
    const health = await this.healthRepo.findOne({
      where: { organization_id: orgId, customer_id: customerId },
    });
    if (!health) throw new NotFoundException('Customer health record not found');
    return health;
  }

  async listCustomerHealth(
    orgId: string,
    query: HealthListQuery = {},
  ): Promise<{ customers: CustomerHealth[]; total: number }> {
    const page = query.page || 1;
    const limit = Math.min(query.limit || 20, 100);
    const skip = (page - 1) * limit;

    const where: any = { organization_id: orgId };
    if (query.health_score) where.health_score = query.health_score;
    if (query.stage) where.stage = query.stage;
    if (query.csm_id) where.csm_id = query.csm_id;

    const [customers, total] = await this.healthRepo.findAndCount({
      where,
      order: { score_value: 'ASC', updated_at: 'DESC' },
      skip,
      take: limit,
    });

    if (query.search) {
      const searchResults = await this.healthRepo
        .createQueryBuilder('h')
        .where('h.organization_id = :orgId', { orgId })
        .andWhere(
          '(h.customer_id ILIKE :search OR h.customer_name ILIKE :search OR h.csm_name ILIKE :search)',
          { search: `%${query.search}%` },
        )
        .orderBy('h.score_value', 'ASC')
        .skip(skip)
        .take(limit)
        .getMany();
      const searchTotal = await this.healthRepo
        .createQueryBuilder('h')
        .where('h.organization_id = :orgId', { orgId })
        .andWhere(
          '(h.customer_id ILIKE :search OR h.customer_name ILIKE :search OR h.csm_name ILIKE :search)',
          { search: `%${query.search}%` },
        )
        .getCount();
      return { customers: searchResults, total: searchTotal };
    }

    return { customers, total };
  }

  // ============================================================
  // Success Tasks
  // ============================================================

  async createTask(
    orgId: string,
    dto: CreateTaskDto,
    actorId?: string,
  ): Promise<SuccessTask> {
    const task = this.taskRepo.create({
      ...dto,
      organization_id: orgId,
      status: SuccessTaskStatus.PENDING,
      priority: dto.priority || 'medium',
      metadata: {},
    } as any);

    const saved: SuccessTask = await this.taskRepo.save(task) as unknown as SuccessTask;

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'cs.task.create',
      resource_type: 'success_task',
      resource_id: saved.id,
      metadata: { customer_id: dto.customer_id, title: dto.title },
    });

    return saved;
  }

  async listTasks(
    orgId: string,
    query: TaskListQuery = {},
  ): Promise<{ tasks: SuccessTask[]; total: number }> {
    const page = query.page || 1;
    const limit = Math.min(query.limit || 20, 100);
    const skip = (page - 1) * limit;

    const where: any = { organization_id: orgId };
    if (query.status) where.status = query.status;
    if (query.priority) where.priority = query.priority;
    if (query.customer_id) where.customer_id = query.customer_id;
    if (query.assigned_to) where.assigned_to = query.assigned_to;

    if (query.overdue_only) {
      where.status = SuccessTaskStatus.PENDING;
      where.due_date = LessThan(new Date());
    }

    const [tasks, total] = await this.taskRepo.findAndCount({
      where,
      order: { due_date: 'ASC', created_at: 'DESC' },
      skip,
      take: limit,
    });

    return { tasks, total };
  }

  async updateTask(
    orgId: string,
    taskId: string,
    dto: UpdateTaskDto,
    actorId?: string,
  ): Promise<SuccessTask> {
    const task = await this.taskRepo.findOne({
      where: { id: taskId, organization_id: orgId },
    });
    if (!task) throw new NotFoundException('Task not found');

    const allowed: Array<keyof UpdateTaskDto> = [
      'title', 'description', 'task_type', 'status', 'priority',
      'assigned_to', 'assigned_to_name', 'due_date', 'completion_notes',
    ];
    for (const key of allowed) {
      if (dto[key] !== undefined) (task as any)[key] = dto[key];
    }

    if (dto.status === SuccessTaskStatus.COMPLETED && !task.completed_at) {
      task.completed_at = new Date();
    }

    task.updated_at = new Date();
    const saved = await this.taskRepo.save(task);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'cs.task.update',
      resource_type: 'success_task',
      resource_id: taskId,
      metadata: { status: dto.status, title: dto.title },
    });

    return saved;
  }

  // ============================================================
  // Health Checks
  // ============================================================

  async createHealthCheck(
    orgId: string,
    dto: CreateHealthCheckDto,
    actorId?: string,
  ): Promise<HealthCheck> {
    const check = this.healthCheckRepo.create({
      ...dto,
      organization_id: orgId,
      max_score: dto.max_score || 100,
      responses: dto.responses || {},
      metadata: {},
    } as any);

    const saved: HealthCheck = await this.healthCheckRepo.save(check) as unknown as HealthCheck;

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'cs.health_check.create',
      resource_type: 'health_check',
      resource_id: saved.id,
      metadata: { customer_id: dto.customer_id, check_type: dto.check_type, score: dto.score },
    });

    return saved;
  }

  async getHealthChecks(
    orgId: string,
    customerId?: string,
    limit = 50,
  ): Promise<HealthCheck[]> {
    const where: any = { organization_id: orgId };
    if (customerId) where.customer_id = customerId;

    return this.healthCheckRepo.find({
      where,
      order: { check_date: 'DESC' },
      take: limit,
    });
  }

  // ============================================================
  // Stats
  // ============================================================

  async getCustomerSuccessStats(orgId: string): Promise<CustomerSuccessStats> {
    const [healthRecords, totalHealth] = await this.healthRepo.findAndCount({
      where: { organization_id: orgId },
    });

    const healthyCount = healthRecords.filter(
      (h) => h.health_score === CustomerHealthScore.HEALTHY,
    ).length;
    const atRiskCount = healthRecords.filter(
      (h) => h.health_score === CustomerHealthScore.AT_RISK,
    ).length;
    const churnRiskCount = healthRecords.filter(
      (h) => h.health_score === CustomerHealthScore.CHURN_RISK,
    ).length;
    const criticalCount = healthRecords.filter(
      (h) => h.health_score === CustomerHealthScore.CRITICAL,
    ).length;

    const totalArr = healthRecords.reduce(
      (sum, h) => sum + Number(h.arr || 0),
      0,
    );
    const totalMrr = healthRecords.reduce(
      (sum, h) => sum + Number(h.mrr || 0),
      0,
    );
    const avgHealthScore =
      totalHealth > 0
        ? Math.round(
            (healthRecords.reduce((sum, h) => sum + h.score_value, 0) /
              totalHealth) *
              100,
          ) / 100
        : 0;

    const [tasks, totalTasks] = await this.taskRepo.findAndCount({
      where: { organization_id: orgId },
    });

    const overdueTasks = tasks.filter(
      (t) =>
        t.status === SuccessTaskStatus.PENDING &&
        t.due_date &&
        new Date(t.due_date) < new Date(),
    ).length;
    const pendingTasks = tasks.filter(
      (t) => t.status === SuccessTaskStatus.PENDING,
    ).length;

    const [healthChecks, totalChecks] = await this.healthCheckRepo.findAndCount({
      where: { organization_id: orgId },
    });

    return {
      total_customers: totalHealth,
      healthy_count: healthyCount,
      at_risk_count: atRiskCount,
      churn_risk_count: churnRiskCount,
      critical_count: criticalCount,
      total_arr: Math.round(totalArr * 100) / 100,
      total_mrr: Math.round(totalMrr * 100) / 100,
      avg_health_score: avgHealthScore,
      overdue_tasks: overdueTasks,
      pending_tasks: pendingTasks,
      total_health_checks: totalChecks,
    };
  }

  // ============================================================
  // Customers CRUD (workspace UI)
  // ============================================================

  async getCustomersSummary(orgId: string) {
    const customers = await this.customerRepo.find({ where: { organization_id: orgId } });
    const countMap = (field: keyof Customer) => {
      const counts: Record<string, number> = {};
      for (const c of customers) {
        const key = String(c[field] || 'unknown');
        counts[key] = (counts[key] || 0) + 1;
      }
      return counts;
    };
    const byStatusMap = countMap('status');
    const bySegmentMap = countMap('segment');
    const byHealthMap = countMap('health_score');
    return {
      total_customers: customers.length,
      at_risk: customers.filter((c) => c.health_score === 'at_risk' || c.health_score === 'critical' || c.status === 'at_risk').length,
      total_lifetime_value: customers.reduce((sum, c) => sum + Number(c.lifetime_value || 0), 0),
      by_status: Object.entries(byStatusMap).map(([status, count]) => ({ status, count: String(count) })),
      by_segment: Object.entries(bySegmentMap).map(([segment, count]) => ({ segment, count: String(count) })),
      by_health: Object.entries(byHealthMap).map(([health_score, count]) => ({ health_score, count: String(count) })),
    };
  }

  async listCustomers(
    orgId: string,
    query: { page?: number; limit?: number; q?: string; status?: string; segment?: string; health_score?: string },
  ) {
    const page = Math.max(1, Number(query?.page || 1));
    const limit = Math.min(100, Math.max(1, Number(query?.limit || 20)));
    const where: any = { organization_id: orgId };
    if (query?.status) where.status = query.status;
    if (query?.segment) where.segment = query.segment;
    if (query?.health_score) where.health_score = query.health_score;
    const all = await this.customerRepo.find({ where, order: { created_at: 'DESC' } });
    const q = (query?.q || '').trim().toLowerCase();
    const filtered = q
      ? all.filter((c) =>
          (c.company_name + ' ' + c.customer_number + ' ' + (c.owner || '') + ' ' + (c.primary_contact_email || ''))
            .toLowerCase()
            .includes(q),
        )
      : all;
    const start = (page - 1) * limit;
    return { items: filtered.slice(start, start + limit), total: filtered.length, page, limit };
  }

  async createCustomer(orgId: string, dto: any, actorId?: string): Promise<Customer> {
    if (!dto?.company_name || !String(dto.company_name).trim()) {
      throw new BadRequestException('company_name is required');
    }
    const count = await this.customerRepo.count({ where: { organization_id: orgId } });
    const customer = this.customerRepo.create({
      organization_id: orgId,
      customer_number: dto.customer_number || `CS-${String(count + 1).padStart(5, '0')}`,
      company_name: String(dto.company_name).trim().slice(0, 200),
      segment: dto.segment || 'enterprise',
      status: dto.status || 'prospect',
      health_score: dto.health_score || 'unknown',
      health_value: Number(dto.health_value || 0),
      owner: dto.owner || null,
      owner_email: dto.owner_email || null,
      primary_contact_email: dto.primary_contact_email || null,
      industry: dto.industry || '',
      annual_revenue: Number(dto.annual_revenue || 0),
      lifetime_value: Number(dto.lifetime_value || 0),
      monthly_recurring_revenue: Number(dto.monthly_recurring_revenue || 0),
      contract_value: Number(dto.contract_value || 0),
      notes: dto.notes || '',
      is_key_account: Boolean(dto.is_key_account),
      created_by: actorId || null,
    });
    return this.customerRepo.save(customer);
  }

  async updateCustomer(orgId: string, id: string, dto: any, actorId?: string): Promise<Customer> {
    const customer = await this.customerRepo.findOne({ where: { id, organization_id: orgId } });
    if (!customer) throw new NotFoundException('Customer not found');
    const allowed = [
      'company_name', 'segment', 'status', 'health_score', 'health_value', 'owner',
      'owner_email', 'primary_contact_email', 'industry', 'annual_revenue',
      'lifetime_value', 'monthly_recurring_revenue', 'contract_value', 'notes', 'is_key_account',
    ];
    for (const key of allowed) {
      if (dto?.[key] !== undefined) (customer as any)[key] = dto[key];
    }
    customer.updated_by = actorId || null;
    return this.customerRepo.save(customer);
  }

  async deleteCustomer(orgId: string, id: string): Promise<{ deleted: boolean }> {
    const customer = await this.customerRepo.findOne({ where: { id, organization_id: orgId } });
    if (!customer) throw new NotFoundException('Customer not found');
    await this.customerRepo.remove(customer);
    return { deleted: true };
  }
}
