import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { RevenueContract } from './entities/revenue-contract.entity';
import { RevenuePerformanceObligation } from './entities/revenue-performance-obligation.entity';
import { RevenueRecognitionSchedule } from './entities/revenue-recognition-schedule.entity';
import {
  optionalUuid,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

const round2 = (n: number): number => Math.round(n * 100) / 100;

@Injectable()
export class RevenueRecognitionService {
  private readonly logger = new Logger(RevenueRecognitionService.name);

  constructor(
    @InjectRepository(RevenueContract)
    private readonly contractRepo: Repository<RevenueContract>,
    @InjectRepository(RevenuePerformanceObligation)
    private readonly poRepo: Repository<RevenuePerformanceObligation>,
    @InjectRepository(RevenueRecognitionSchedule)
    private readonly scheduleRepo: Repository<RevenueRecognitionSchedule>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async getSummary(orgId: string) {
    const [contracts, pos, schedules] = await Promise.all([
      this.contractRepo.find({ where: { organization_id: orgId } }),
      this.poRepo.find({ where: { organization_id: orgId } }),
      this.scheduleRepo.find({ where: { organization_id: orgId } }),
    ]);

    const activeContracts = contracts.filter(
      (c) => c.status === 'active',
    ).length;
    const totalContractValue = round2(
      contracts.reduce((acc, c) => acc + c.total_contract_value, 0),
    );
    const totalRecognized = round2(
      contracts.reduce((acc, c) => acc + c.total_recognized_revenue, 0),
    );
    const totalDeferred = round2(
      contracts.reduce((acc, c) => acc + c.total_deferred_revenue, 0),
    );
    const totalUnbilled = round2(
      pos.reduce((acc, p) => acc + p.unbilled_revenue, 0),
    );

    const totalRecognizedThisPeriod = round2(
      schedules.reduce(
        (acc, s) => acc + (s.status === 'recognized' ? s.net_amount : 0),
        0,
      ),
    );

    const byType: Record<string, number> = {};
    for (const c of contracts) {
      byType[c.type] = (byType[c.type] || 0) + c.total_contract_value;
    }

    const byStatus: Record<string, number> = {};
    for (const c of contracts) {
      byStatus[c.status] = (byStatus[c.status] || 0) + 1;
    }

    return {
      total_contracts: contracts.length,
      active_contracts: activeContracts,
      total_contract_value: totalContractValue,
      total_recognized_revenue: totalRecognized,
      total_deferred_revenue: totalDeferred,
      total_unbilled_revenue: totalUnbilled,
      recognized_this_period: totalRecognizedThisPeriod,
      total_performance_obligations: pos.length,
      total_recognition_events: schedules.length,
      contracts_by_type: byType,
      contracts_by_status: byStatus,
    };
  }

  async listContracts(orgId: string, filters: { status?: string; type?: string } = {}) {
    const qb = this.contractRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId });
    if (filters.status) {
      qb.andWhere('c.status = :status', { status: filters.status });
    }
    if (filters.type) {
      qb.andWhere('c.type = :type', { type: filters.type });
    }
    return qb.orderBy('c.created_at', 'DESC').getMany();
  }

  async getContract(orgId: string, id: string) {
    const contract = await this.contractRepo.findOne({
      where: { id, organization_id: orgId },
      relations: ['performance_obligations'],
    });
    if (!contract) throw new NotFoundException('Revenue contract not found');
    return contract;
  }

  async createContract(
    actor: any,
    body: {
      contract_number: string;
      title: string;
      description?: string;
      type: string;
      customer_id?: string | null;
      customer_name?: string | null;
      parties?: any[];
      terms?: Record<string, unknown>;
      total_contract_value?: number;
      start_date?: string | null;
      end_date?: string | null;
    },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['contract_number', 'title', 'type']);
    const contractNumber = requireString(
      body.contract_number,
      'contract_number',
      { min: 1, max: 100 },
    );
    const title = requireString(body.title, 'title', { min: 2, max: 200 });
    const type = requireEnum(body.type, 'type', [
      'sale_of_goods',
      'sale_of_services',
      'subscription',
      'license',
      'maintenance',
      'support',
      'combination',
      'other',
    ]);

    const existing = await this.contractRepo.findOne({
      where: { organization_id: orgId, contract_number: contractNumber },
    });
    if (existing) {
      throw new ConflictException(
        'A contract with this contract_number already exists',
      );
    }

    const totalValue = requireNumber(
      body.total_contract_value,
      'total_contract_value',
      { min: 0 },
    ) || 0;

    const saved = await this.contractRepo.save(
      this.contractRepo.create({
        organization_id: orgId,
        contract_number: contractNumber,
        title,
        description: String(body.description || '').slice(0, 2000),
        type,
        status: 'draft',
        customer_id: body.customer_id || null,
        customer_name: body.customer_name || null,
        parties: Array.isArray(body.parties) ? body.parties : [],
        terms: body.terms || {},
        total_contract_value: totalValue,
        total_allocated_value: 0,
        total_recognized_revenue: 0,
        total_deferred_revenue: 0,
        start_date: body.start_date || null,
        end_date: body.end_date || null,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'revenue.contract_create',
      resource_type: 'revenue_contract',
      resource_id: saved.id,
      metadata: {
        contract_number: saved.contract_number,
        type: saved.type,
        total_contract_value: totalValue,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'revenue.contract_created', {
      contract_id: saved.id,
      contract_number: saved.contract_number,
      type: saved.type,
    });

    return saved;
  }

  async activateContract(orgId: string, id: string, actor: any) {
    const contract = await this.contractRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!contract) throw new NotFoundException('Revenue contract not found');
    if (contract.status !== 'draft') {
      throw new ConflictException(
        `Cannot activate contract in status ${contract.status}`,
      );
    }

    contract.status = 'active';
    contract.effective_at = new Date();
    contract.version += 1;
    const saved = await this.contractRepo.save(contract);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'revenue.contract_activate',
      resource_type: 'revenue_contract',
      resource_id: saved.id,
      metadata: { contract_number: saved.contract_number },
    });

    await this.webhooks?.dispatchEvent(orgId, 'revenue.contract_activated', {
      contract_id: saved.id,
      contract_number: saved.contract_number,
    });

    return saved;
  }

  async createPerformanceObligation(
    orgId: string,
    contractId: string,
    actor: any,
    body: {
      obligation_number: string;
      title: string;
      description?: string;
      type: string;
      recognition_method: string;
      transaction_price: number;
      standalone_selling_price?: number;
      start_date?: string | null;
      end_date?: string | null;
    },
  ) {
    const contract = await this.contractRepo.findOne({
      where: { id: contractId, organization_id: orgId },
    });
    if (!contract) throw new NotFoundException('Revenue contract not found');

    const obligationNumber = requireString(
      body.obligation_number,
      'obligation_number',
      { min: 1, max: 200 },
    );
    const title = requireString(body.title, 'title', { min: 2, max: 200 });
    const type = requireEnum(body.type, 'type', [
      'goods',
      'services',
      'subscription',
      'license',
      'maintenance',
      'support',
      'other',
    ]);
    const recognitionMethod = requireEnum(
      body.recognition_method,
      'recognition_method',
      [
        'point_in_time',
        'over_time',
        'milestone',
        'output_method',
        'input_method',
        'straight_line',
        'usage_based',
      ],
    );
    const transactionPrice = requireNumber(
      body.transaction_price,
      'transaction_price',
      { min: 0, required: true },
    )!;
    const standalonePrice =
      requireNumber(body.standalone_selling_price, 'standalone_selling_price', {
        min: 0,
      }) || transactionPrice;

    const existing = await this.poRepo.findOne({
      where: { organization_id: orgId, obligation_number: obligationNumber },
    });
    if (existing) {
      throw new ConflictException(
        'A performance obligation with this obligation_number already exists',
      );
    }

    const saved = await this.poRepo.save(
      this.poRepo.create({
        organization_id: orgId,
        contract_id: contractId,
        obligation_number: obligationNumber,
        title,
        description: String(body.description || '').slice(0, 2000),
        type,
        recognition_method: recognitionMethod,
        transaction_price: transactionPrice,
        standalone_selling_price: standalonePrice,
        allocated_transaction_price: transactionPrice,
        recognized_revenue: 0,
        deferred_revenue: transactionPrice,
        unbilled_revenue: transactionPrice,
        status: 'pending',
        allocation: {
          allocated_price: transactionPrice,
          standalone_price: standalonePrice,
          discount_allocated: 0,
          allocation_method: 'relative_standalone_selling_price',
        },
        progress: {
          percentage_complete: 0,
          units_delivered: 0,
          units_total: 0,
          last_measured_at: null,
          measure_method: 'not_measured',
        },
        start_date: body.start_date || null,
        end_date: body.end_date || null,
        created_by: actor.id || null,
      }),
    );

    contract.total_allocated_value = round2(
      contract.total_allocated_value + saved.allocated_transaction_price,
    );
    contract.total_deferred_revenue = round2(
      contract.total_deferred_revenue + saved.deferred_revenue,
    );
    contract.version += 1;
    await this.contractRepo.save(contract);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'revenue.po_create',
      resource_type: 'revenue_performance_obligation',
      resource_id: saved.id,
      metadata: {
        contract_id: contractId,
        obligation_number: saved.obligation_number,
        transaction_price: transactionPrice,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'revenue.po_created', {
      po_id: saved.id,
      contract_id: contractId,
      obligation_number: saved.obligation_number,
      allocated_price: saved.allocated_transaction_price,
    });

    return saved;
  }

  async recognizeRevenue(
    orgId: string,
    poId: string,
    actor: any,
    body: {
      recognition_date: string;
      recognized_amount: number;
      invoice_id?: string | null;
      invoice_number?: string | null;
      notes?: string;
    },
  ) {
    const po = await this.poRepo.findOne({
      where: { id: poId, organization_id: orgId },
    });
    if (!po) throw new NotFoundException('Performance obligation not found');

    const recognitionDate = requireString(
      body.recognition_date,
      'recognition_date',
    );
    const recognizedAmount = requireNumber(
      body.recognized_amount,
      'recognized_amount',
      { min: 0, required: true },
    )!;

    if (recognizedAmount > po.deferred_revenue + 0.01) {
      throw new BadRequestException(
        `Cannot recognize ${recognizedAmount}; only ${po.deferred_revenue} deferred revenue available`,
      );
    }

    const scheduleNumber = `REV-${recognitionDate.replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

    const saved = await this.scheduleRepo.save(
      this.scheduleRepo.create({
        organization_id: orgId,
        performance_obligation_id: poId,
        schedule_number: scheduleNumber,
        recognition_date: recognitionDate,
        recognized_amount: recognizedAmount,
        reversed_amount: 0,
        net_amount: recognizedAmount,
        status: 'recognized',
        events: [
          {
            event_id: `evt-${Date.now()}`,
            event_type: 'recognition',
            amount: recognizedAmount,
            event_date: recognitionDate,
            reason: body.notes || 'Revenue recognition',
            reference: scheduleNumber,
          },
        ],
        invoice_id: body.invoice_id || null,
        invoice_number: body.invoice_number || null,
        notes: String(body.notes || '').slice(0, 1000),
        created_by: actor.id || null,
      }),
    );

    po.recognized_revenue = round2(po.recognized_revenue + recognizedAmount);
    po.deferred_revenue = round2(po.deferred_revenue - recognizedAmount);
    po.unbilled_revenue = round2(po.unbilled_revenue - recognizedAmount);
    if (!po.progress) {
      po.progress = {} as any;
    }
    po.progress.percentage_complete = po.transaction_price > 0
      ? round2((po.recognized_revenue / po.transaction_price) * 100)
      : 0;
    po.version += 1;
    await this.poRepo.save(po);

    const contract = await this.contractRepo.findOne({
      where: { id: po.contract_id, organization_id: orgId },
    });
    if (contract) {
      contract.total_recognized_revenue = round2(
        contract.total_recognized_revenue + recognizedAmount,
      );
      contract.total_deferred_revenue = round2(
        Math.max(0, contract.total_deferred_revenue - recognizedAmount),
      );
      contract.version += 1;
      await this.contractRepo.save(contract);
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'revenue.recognize',
      resource_type: 'revenue_recognition_schedule',
      resource_id: saved.id,
      metadata: {
        po_id: poId,
        recognition_date: recognitionDate,
        recognized_amount: recognizedAmount,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'revenue.recognized', {
      schedule_id: saved.id,
      po_id: poId,
      contract_id: po.contract_id,
      recognized_amount: recognizedAmount,
    });

    return saved;
  }

  async listPerformanceObligations(orgId: string, contractId?: string) {
    const qb = this.poRepo
      .createQueryBuilder('po')
      .where('po.organization_id = :orgId', { orgId });
    if (contractId) {
      qb.andWhere('po.contract_id = :contractId', { contractId });
    }
    return qb.orderBy('po.created_at', 'DESC').getMany();
  }

  async listRecognitionSchedules(orgId: string, poId?: string) {
    const qb = this.scheduleRepo
      .createQueryBuilder('rs')
      .where('rs.organization_id = :orgId', { orgId });
    if (poId) {
      qb.andWhere('rs.performance_obligation_id = :poId', { poId });
    }
    return qb.orderBy('rs.recognition_date', 'DESC').getMany();
  }

  async reverseRecognition(
    orgId: string,
    scheduleId: string,
    actor: any,
    body: { reason: string; reversal_date?: string },
  ) {
    const schedule = await this.scheduleRepo.findOne({
      where: { id: scheduleId, organization_id: orgId },
    });
    if (!schedule) throw new NotFoundException('Recognition schedule not found');
    if (schedule.status !== 'recognized') {
      throw new ConflictException(
        `Cannot reverse recognition in status ${schedule.status}`,
      );
    }

    const reversalDate = body.reversal_date || new Date().toISOString().slice(0, 10);

    schedule.status = 'reversed';
    schedule.reversed_amount = schedule.recognized_amount;
    schedule.net_amount = 0;
    schedule.events = [
      ...(schedule.events || []),
      {
        event_id: `evt-${Date.now()}`,
        event_type: 'reversal',
        amount: schedule.recognized_amount,
        event_date: reversalDate,
        reason: String(body.reason || '').slice(0, 500),
        reference: `REVERSAL-${schedule.schedule_number}`,
      },
    ];
    schedule.version += 1;
    const saved = await this.scheduleRepo.save(schedule);

    const po = await this.poRepo.findOne({
      where: { id: schedule.performance_obligation_id, organization_id: orgId },
    });
    if (po) {
      po.recognized_revenue = round2(
        Math.max(0, po.recognized_revenue - schedule.recognized_amount),
      );
      po.deferred_revenue = round2(
        po.deferred_revenue + schedule.recognized_amount,
      );
      po.unbilled_revenue = round2(
        po.unbilled_revenue + schedule.recognized_amount,
      );
      if (!po.progress) {
        po.progress = {} as any;
      }
      po.progress.percentage_complete = po.transaction_price > 0
        ? round2((po.recognized_revenue / po.transaction_price) * 100)
        : 0;
      po.version += 1;
      await this.poRepo.save(po);
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'revenue.reverse',
      resource_type: 'revenue_recognition_schedule',
      resource_id: saved.id,
      metadata: {
        schedule_id: scheduleId,
        reversal_amount: schedule.recognized_amount,
        reason: body.reason,
      },
    });

    return saved;
  }
}
