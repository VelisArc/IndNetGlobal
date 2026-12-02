import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, DataSource, In, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  optionalUuid,
  parseBoundedInt,
  parsePagination,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import { AGREEMENT_PARTIES, AGREEMENT_STATUSES, AGREEMENT_TRANSITIONS, AGREEMENT_TYPES, APPROVAL_STEP_STATUSES, ClmAgreement, ClmAmendment, ClmApprovalStep, ClmObligation, ClmTemplate, OBLIGATION_STATUSES, AgreementStatus } from './entities/clm.entity';

/** Fields a workspace may change on an agreement. */
const AGREEMENT_WRITE_FIELDS = [
  'title',
  'agreement_type',
  'counterparty_role',
  'counterparty_id',
  'counterparty_name',
  'counterparty_email',
  'start_date',
  'end_date',
  'notice_period_days',
  'auto_renew',
  'contract_value',
  'currency',
  'payment_terms_days',
  'governing_law',
  'description',
  'clauses',
  'document_url',
  'document_name',
  'notes',
  'owner_user_id',
] as const;

/** Fields that may only be changed through an amendment. */
const AMENDMENT_PROTECTED_FIELDS = [
  'agreement_number',
  'organization_id',
  'status',
  'created_by',
  'created_at',
] as const;

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class ClmService {
  constructor(
    @InjectRepository(ClmTemplate)
    private readonly templateRepo: Repository<ClmTemplate>,
    @InjectRepository(ClmAgreement)
    private readonly agreementRepo: Repository<ClmAgreement>,
    @InjectRepository(ClmObligation)
    private readonly obligationRepo: Repository<ClmObligation>,
    @InjectRepository(ClmAmendment)
    private readonly amendmentRepo: Repository<ClmAmendment>,
    @InjectRepository(ClmApprovalStep)
    private readonly approvalRepo: Repository<ClmApprovalStep>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ============================================================
  // Templates
  // ============================================================

  /** Agreement templates available to the workspace. */
  async listTemplates(orgId: string, query: any = {}) {
    const window = parsePagination(query, { defaultLimit: 50, maxLimit: 200 });
    const [items, total] = await this.templateRepo.findAndCount({
      where: { organization_id: orgId },
      order: { name: 'ASC' },
      skip: window.skip,
      take: window.take,
    });
    return {
      items,
      total,
      page: window.page,
      limit: window.limit,
      pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  /** Create a reusable agreement template. */
  async createTemplate(actor: any, body: any) {
    const orgId = actor.organization_id;
    requireFields(body, ['name']);
    const name = requireString(body.name, 'name', {
      min: 2,
      max: 200,
      required: true,
    })!;
    const clauses = this.normalizeClauses(body.clauses);
    const saved = await this.templateRepo.save(
      this.templateRepo.create({
        organization_id: orgId,
        name,
        agreement_type: requireEnum(
          body.agreement_type ?? 'supply',
          'agreement_type',
          AGREEMENT_TYPES,
        ),
        description:
          requireString(body.description, 'description', { max: 2000 }) ?? '',
        clauses,
        default_term_days:
          requireNumber(body.default_term_days, 'default_term_days', {
            min: 0,
            max: 3650,
          }) ?? 30,
        default_notice_days:
          requireNumber(body.default_notice_days, 'default_notice_days', {
            min: 0,
            max: 365,
          }) ?? 30,
        default_payment_terms_days:
          requireNumber(body.default_payment_terms_days, 'default_payment_terms_days', {
            min: 0,
            max: 365,
          }) ?? 0,
        default_auto_renew: body.default_auto_renew === true,
        default_governing_law:
          requireString(body.default_governing_law, 'default_governing_law', {
            max: 100,
          }) ?? '',
        is_active: body.is_active !== false,
        created_by: actor.id || null,
        updated_by: actor.id || null,
      }),
    );
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'clm.template_created',
      resource_type: 'clm_template',
      resource_id: saved.id,
      metadata: { name: saved.name, agreement_type: saved.agreement_type },
    });
    return saved;
  }

  /** Update a template. */
  async updateTemplate(actor: any, id: string, body: any) {
    const orgId = actor.organization_id;
    optionalUuid(id, 'id');
    const template = await this.templateRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!template) throw new NotFoundException('Agreement template not found');

    if (body.name !== undefined) {
      template.name =
        requireString(body.name, 'name', { min: 2, max: 200, required: true }) ??
        template.name;
    }
    if (body.agreement_type !== undefined) {
      template.agreement_type = requireEnum(
        body.agreement_type,
        'agreement_type',
        AGREEMENT_TYPES,
      );
    }
    if (body.description !== undefined) {
      template.description =
        requireString(body.description, 'description', { max: 2000 }) ?? '';
    }
    if (body.clauses !== undefined) {
      template.clauses = this.normalizeClauses(body.clauses);
    }
    if (body.default_term_days !== undefined) {
      template.default_term_days =
        requireNumber(body.default_term_days, 'default_term_days', {
          min: 0,
          max: 3650,
        }) ?? template.default_term_days;
    }
    if (body.default_notice_days !== undefined) {
      template.default_notice_days =
        requireNumber(body.default_notice_days, 'default_notice_days', {
          min: 0,
          max: 365,
        }) ?? template.default_notice_days;
    }
    if (body.default_payment_terms_days !== undefined) {
      template.default_payment_terms_days =
        requireNumber(
          body.default_payment_terms_days,
          'default_payment_terms_days',
          { min: 0, max: 365 },
        ) ?? template.default_payment_terms_days;
    }
    if (body.default_auto_renew !== undefined) {
      template.default_auto_renew = body.default_auto_renew === true;
    }
    if (body.default_governing_law !== undefined) {
      template.default_governing_law =
        requireString(body.default_governing_law, 'default_governing_law', {
          max: 100,
        }) ?? '';
    }
    if (body.is_active !== undefined) {
      template.is_active = body.is_active === true;
    }
    template.updated_by = actor.id || null;

    const saved = await this.templateRepo.save(template);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'clm.template_updated',
      resource_type: 'clm_template',
      resource_id: saved.id,
      metadata: { name: saved.name },
    });
    return saved;
  }

  /** Deactivate a template. */
  async archiveTemplate(actor: any, id: string) {
    const orgId = actor.organization_id;
    optionalUuid(id, 'id');
    const template = await this.templateRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!template) throw new NotFoundException('Agreement template not found');
    template.is_active = false;
    template.updated_by = actor.id || null;
    const saved = await this.templateRepo.save(template);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'clm.template_archived',
      resource_type: 'clm_template',
      resource_id: saved.id,
      metadata: { name: saved.name },
    });
    return saved;
  }

  // ============================================================
  // Agreements
  // ============================================================

  /** List agreements with optional status and type filters. */
  async listAgreements(orgId: string, query: any = {}) {
    const window = parsePagination(query, { defaultLimit: 20, maxLimit: 100 });
    const where: Record<string, unknown> = { organization_id: orgId };
    if (query.status) {
      where.status = requireEnum(query.status, 'status', AGREEMENT_STATUSES);
    }
    if (query.agreement_type) {
      where.agreement_type = requireEnum(
        query.agreement_type,
        'agreement_type',
        AGREEMENT_TYPES,
      );
    }
    const q = String(query.q || '').trim();
    const [items, total] = await this.agreementRepo.findAndCount({
      where,
      order: { created_at: 'DESC' },
      skip: window.skip,
      take: window.take,
    });
    const filtered = q
      ? items.filter((agreement) =>
          [
            agreement.title,
            agreement.agreement_number,
            agreement.counterparty_name,
          ].some((field) => String(field || '').toLowerCase().includes(q.toLowerCase())),
        )
      : items;
    return {
      items: filtered,
      total,
      page: window.page,
      limit: window.limit,
      pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  /** One agreement with its obligations, amendments and approval chain. */
  async getAgreement(orgId: string, id: string) {
    optionalUuid(id, 'id');
    const agreement = await this.agreementRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!agreement) throw new NotFoundException('Agreement not found');
    const [obligations, amendments, approvals] = await Promise.all([
      this.obligationRepo.find({
        where: { agreement_id: id, organization_id: orgId },
        order: { due_date: 'ASC' },
      }),
      this.amendmentRepo.find({
        where: { agreement_id: id, organization_id: orgId },
        order: { amendment_number: 'DESC' },
      }),
      this.approvalRepo.find({
        where: { agreement_id: id, organization_id: orgId },
        order: { step_order: 'ASC' },
      }),
    ]);
    return { ...agreement, obligations, amendments, approvals };
  }

  /**
   * Raise a new agreement, optionally from a template.
   */
  async createAgreement(actor: any, body: any) {
    const orgId = actor.organization_id;
    requireFields(body, ['title']);
    const title = requireString(body.title, 'title', {
      min: 2,
      max: 300,
      required: true,
    })!;

    let template: ClmTemplate | null = null;
    if (body.template_id) {
      template = await this.templateRepo.findOne({
        where: { id: body.template_id, organization_id: orgId },
      });
      if (!template) throw new NotFoundException('Agreement template not found');
      if (!template.is_active) {
        throw new BadRequestException('This template is archived');
      }
    }

    const startDate = body.start_date
      ? this.toDateString(body.start_date, 'start_date')
      : null;
    const endDate = body.end_date
      ? this.toDateString(body.end_date, 'end_date')
      : null;
    if (startDate && endDate && endDate < startDate) {
      throw new BadRequestException('end_date cannot be before start_date');
    }

    const agreementNumber = await this.nextAgreementNumber(orgId);

    const clauses: Record<string, string> = {};
    if (template) {
      for (const clause of template.clauses) {
        clauses[clause.key] = '';
      }
    }
    if (body.clauses && typeof body.clauses === 'object') {
      for (const [key, value] of Object.entries(body.clauses)) {
        clauses[String(key).slice(0, 80)] = String(value ?? '').slice(0, 4000);
      }
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const agreement = await manager.getRepository(ClmAgreement).save(
        manager.getRepository(ClmAgreement).create({
          organization_id: orgId,
          agreement_number: agreementNumber,
          title,
          agreement_type: requireEnum(
            body.agreement_type ?? template?.agreement_type ?? 'supply',
            'agreement_type',
            AGREEMENT_TYPES,
          ),
          counterparty_role: requireEnum(
            body.counterparty_role ?? 'supplier',
            'counterparty_role',
            AGREEMENT_PARTIES,
          ),
          counterparty_id: body.counterparty_id || null,
          counterparty_name:
            requireString(body.counterparty_name, 'counterparty_name', {
              max: 300,
            }) ?? '',
          counterparty_email:
            requireString(body.counterparty_email, 'counterparty_email', {
              max: 300,
            }) ?? '',
          status: 'draft',
          template_id: template?.id ?? null,
          start_date: startDate,
          end_date:
            endDate ??
            (template?.default_term_days
              ? this.addDays(new Date(), template.default_term_days)
              : null),
          notice_period_days:
            requireNumber(body.notice_period_days, 'notice_period_days', {
              min: 0,
              max: 365,
            }) ??
            template?.default_notice_days ??
            30,
          auto_renew:
            body.auto_renew === undefined
              ? Boolean(template?.default_auto_renew)
              : body.auto_renew === true,
          contract_value:
            requireNumber(body.contract_value, 'contract_value', {
              min: 0,
            }) ?? 0,
          currency:
            requireString(body.currency, 'currency', { min: 3, max: 10 }) ?? 'INR',
          payment_terms_days:
            requireNumber(body.payment_terms_days, 'payment_terms_days', {
              min: 0,
              max: 365,
            }) ??
            template?.default_payment_terms_days ??
            0,
          governing_law:
            requireString(body.governing_law, 'governing_law', { max: 100 }) ??
            template?.default_governing_law ??
            '',
          description:
            requireString(body.description, 'description', { max: 4000 }) ?? '',
          clauses,
          document_url:
            requireString(body.document_url, 'document_url', { max: 500 }) ?? '',
          document_name:
            requireString(body.document_name, 'document_name', { max: 300 }) ?? '',
          notes: requireString(body.notes, 'notes', { max: 4000 }) ?? '',
          owner_user_id: body.owner_user_id || actor.id || null,
          owner_name: this.actorName(actor),
          created_by: actor.id || null,
          updated_by: actor.id || null,
        }),
      );

      const steps = Array.isArray(body.approval_chain) ? body.approval_chain : [];
      if (steps.length) {
        const chain = steps.slice(0, 10).map((step: any, index: number) => ({
          organization_id: orgId,
          agreement_id: agreement.id,
          step_order: index + 1,
          label:
            requireString(step?.label, 'approval_chain[].label', {
              min: 2,
              max: 200,
            }) ?? `Approval ${index + 1}`,
          approver_role:
            requireString(step?.approver_role, 'approval_chain[].approver_role', {
              max: 40,
            }) ?? 'org_admin',
          status: 'pending' as const,
        }));
        await manager.getRepository(ClmApprovalStep).save(chain);
      }

      return agreement;
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'clm.agreement_created',
      resource_type: 'clm_agreement',
      resource_id: saved.id,
      metadata: {
        agreement_number: saved.agreement_number,
        title: saved.title,
        agreement_type: saved.agreement_type,
        template_id: saved.template_id,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'clm.agreement.created', {
      agreement_id: saved.id,
      agreement_number: saved.agreement_number,
      title: saved.title,
      agreement_type: saved.agreement_type,
    });
    return saved;
  }

  /**
   * Update the editable fields of an agreement.
   */
  async updateAgreement(actor: any, id: string, body: any) {
    const orgId = actor.organization_id;
    optionalUuid(id, 'id');
    const agreement = await this.agreementRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!agreement) throw new NotFoundException('Agreement not found');
    if (agreement.status === 'terminated' || agreement.status === 'expired') {
      throw new ConflictException(
        `A ${agreement.status} agreement can no longer be edited`,
      );
    }

    const patch: Record<string, unknown> = {};
    for (const field of AGREEMENT_WRITE_FIELDS) {
      if (body?.[field] !== undefined) patch[field] = body[field];
    }
    for (const field of AMENDMENT_PROTECTED_FIELDS) delete patch[field];

    if (patch.title !== undefined) {
      patch.title = requireString(patch.title, 'title', {
        min: 2,
        max: 300,
        required: true,
      });
    }
    if (patch.agreement_type !== undefined) {
      patch.agreement_type = requireEnum(
        patch.agreement_type,
        'agreement_type',
        AGREEMENT_TYPES,
      );
    }
    if (patch.counterparty_role !== undefined) {
      patch.counterparty_role = requireEnum(
        patch.counterparty_role,
        'counterparty_role',
        AGREEMENT_PARTIES,
      );
    }
    if (patch.start_date !== undefined) {
      patch.start_date = patch.start_date
        ? this.toDateString(patch.start_date, 'start_date')
        : null;
    }
    if (patch.end_date !== undefined) {
      patch.end_date = patch.end_date
        ? this.toDateString(patch.end_date, 'end_date')
        : null;
    }
    const startDate = (patch.start_date as string | null) ?? agreement.start_date;
    const endDate = (patch.end_date as string | null) ?? agreement.end_date;
    if (startDate && endDate && endDate < startDate) {
      throw new BadRequestException('end_date cannot be before start_date');
    }
    if (patch.notice_period_days !== undefined) {
      patch.notice_period_days =
        requireNumber(patch.notice_period_days, 'notice_period_days', {
          min: 0,
          max: 365,
        }) ?? agreement.notice_period_days;
    }
    if (patch.contract_value !== undefined) {
      patch.contract_value =
        requireNumber(patch.contract_value, 'contract_value', { min: 0 }) ?? 0;
    }
    if (patch.currency !== undefined) {
      patch.currency =
        requireString(patch.currency, 'currency', { min: 3, max: 10 }) ??
        agreement.currency;
    }
    if (patch.payment_terms_days !== undefined) {
      patch.payment_terms_days =
        requireNumber(patch.payment_terms_days, 'payment_terms_days', {
          min: 0,
          max: 365,
        }) ?? agreement.payment_terms_days;
    }
    if (patch.auto_renew !== undefined) {
      patch.auto_renew = patch.auto_renew === true;
    }
    if (patch.description !== undefined) {
      patch.description =
        requireString(patch.description, 'description', { max: 4000 }) ?? '';
    }
    if (patch.notes !== undefined) {
      patch.notes = requireString(patch.notes, 'notes', { max: 4000 }) ?? '';
    }
    if (patch.document_url !== undefined) {
      patch.document_url =
        requireString(patch.document_url, 'document_url', { max: 500 }) ?? '';
    }
    if (patch.document_name !== undefined) {
      patch.document_name =
        requireString(patch.document_name, 'document_name', { max: 300 }) ?? '';
    }
    if (patch.clauses !== undefined) {
      const clauses: Record<string, string> = {};
      if (patch.clauses && typeof patch.clauses === 'object') {
        for (const [key, value] of Object.entries(
          patch.clauses as Record<string, unknown>,
        )) {
          clauses[String(key).slice(0, 80)] = String(value ?? '').slice(0, 4000);
        }
      }
      patch.clauses = clauses;
    }

    Object.assign(agreement, patch);
    agreement.updated_by = actor.id || null;
    agreement.version += 1;
    const saved = await this.agreementRepo.save(agreement);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'clm.agreement_updated',
      resource_type: 'clm_agreement',
      resource_id: saved.id,
      metadata: {
        agreement_number: saved.agreement_number,
        changed_fields: Object.keys(patch),
      },
    });
    return saved;
  }

  /**
   * Move an agreement through its lifecycle.
   *
   * The transition is validated against the state machine, required clauses
   * must be answered before activation, and an approval chain — when present —
   * must be fully approved before the agreement can become active.
   */
  async transitionAgreement(actor: any, id: string, body: any = {}) {
    const orgId = actor.organization_id;
    optionalUuid(id, 'id');
    const target = requireEnum(
      body.status,
      'status',
      AGREEMENT_STATUSES,
    ) as AgreementStatus;

    const agreement = await this.agreementRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!agreement) throw new NotFoundException('Agreement not found');

    const allowed = AGREEMENT_TRANSITIONS[agreement.status] || [];
    if (!allowed.includes(target)) {
      throw new ConflictException(
        `An agreement in status '${agreement.status}' cannot move to '${target}'`,
      );
    }

    if (target === 'active') {
      await this.assertActivatable(orgId, agreement);
    }
    if (target === 'terminated') {
      agreement.termination_reason =
        requireString(body.reason, 'reason', { min: 3, max: 500 }) ??
        agreement.termination_reason;
    }

    agreement.status = target;
    agreement.version += 1;
    agreement.updated_by = actor.id || null;
    if (target === 'active') agreement.activated_at = new Date();
    if (target === 'approved') agreement.approved_at = new Date();

    const saved = await this.agreementRepo.save(agreement);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: `clm.agreement_${target}`,
      resource_type: 'clm_agreement',
      resource_id: saved.id,
      metadata: {
        agreement_number: saved.agreement_number,
        from: body.previous_status ?? undefined,
        to: target,
        reason: body.reason,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, `clm.agreement.${target}`, {
      agreement_id: saved.id,
      agreement_number: saved.agreement_number,
      title: saved.title,
      status: saved.status,
      end_date: saved.end_date,
    });
    return saved;
  }

  /**
   * Record an amendment: applies the change and keeps the before/after trail.
   */
  async amendAgreement(actor: any, id: string, body: any = {}) {
    const orgId = actor.organization_id;
    optionalUuid(id, 'id');
    requireFields(body, ['summary', 'changes']);
    const summary = requireString(body.summary, 'summary', {
      min: 3,
      max: 500,
      required: true,
    })!;

    const agreement = await this.agreementRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!agreement) throw new NotFoundException('Agreement not found');
    if (agreement.status === 'terminated' || agreement.status === 'expired') {
      throw new ConflictException(
        `A ${agreement.status} agreement can no longer be amended`,
      );
    }
    if (!body.changes || typeof body.changes !== 'object') {
      throw new BadRequestException('changes must be an object');
    }

    const allowedFields = new Set<string>(AGREEMENT_WRITE_FIELDS);
    const changes: ClmAmendment['changes'] = {};
    for (const [key, value] of Object.entries(
      body.changes as Record<string, unknown>,
    )) {
      if (!allowedFields.has(key)) {
        throw new BadRequestException(
          `'${key}' cannot be amended. Raise the change through a new agreement or update the editable fields instead.`,
        );
      }
      changes[key] = {
        previous: (agreement as unknown as Record<string, unknown>)[key] ?? null,
        applied: value ?? null,
      };
    }
    if (!Object.keys(changes).length) {
      throw new BadRequestException('changes must contain at least one field');
    }

    const amendment = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(ClmAgreement);
      for (const [key, change] of Object.entries(changes)) {
        agreement[key] = change.applied;
      }
      agreement.version += 1;
      agreement.updated_by = actor.id || null;
      await repo.save(agreement);

      const latest = await manager.getRepository(ClmAmendment).findOne({
        where: { agreement_id: id, organization_id: orgId },
        order: { amendment_number: 'DESC' },
      });
      return manager.getRepository(ClmAmendment).save(
        manager.getRepository(ClmAmendment).create({
          organization_id: orgId,
          agreement_id: id,
          amendment_number: (latest?.amendment_number ?? 0) + 1,
          summary,
          changes,
          effective_date: body.effective_date
            ? this.toDateString(body.effective_date, 'effective_date')
            : null,
          document_url:
            requireString(body.document_url, 'document_url', { max: 500 }) ?? '',
          created_by: actor.id || null,
          created_by_name: this.actorName(actor),
        }),
      );
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'clm.agreement_amended',
      resource_type: 'clm_agreement',
      resource_id: id,
      metadata: {
        agreement_number: agreement.agreement_number,
        amendment_number: amendment.amendment_number,
        fields: Object.keys(changes),
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'clm.agreement.amended', {
      agreement_id: id,
      amendment_number: amendment.amendment_number,
      fields: Object.keys(changes),
    });
    return amendment;
  }

  // ============================================================
  // Approvals
  // ============================================================

  /** Decide one approval step of an agreement. */
  async decideApproval(actor: any, id: string, body: any = {}) {
    const orgId = actor.organization_id;
    optionalUuid(id, 'id');
    const decision = requireEnum(
      body.decision,
      'decision',
      ['approve', 'reject', 'skip'] as const,
    );
    const step = await this.approvalRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!step) throw new NotFoundException('Approval step not found');
    if (step.status !== 'pending') {
      throw new ConflictException(
        `This approval step was already ${step.status}`,
      );
    }

    const agreement = await this.agreementRepo.findOne({
      where: { id: step.agreement_id, organization_id: orgId },
    });
    if (!agreement) throw new NotFoundException('Agreement not found');

    step.status =
      decision === 'approve'
        ? 'approved'
        : decision === 'reject'
          ? 'rejected'
          : 'skipped';
    step.decided_by = actor.id || null;
    step.decided_by_name = this.actorName(actor);
    step.decided_at = new Date();
    step.comment =
      requireString(body.comment, 'comment', { max: 1000 }) ?? step.comment;
    const saved = await this.approvalRepo.save(step);

    if (decision === 'reject' && agreement.status === 'in_review') {
      agreement.status = 'draft';
      agreement.version += 1;
      agreement.updated_by = actor.id || null;
      await this.agreementRepo.save(agreement);
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: `clm.approval_${decision}`,
      resource_type: 'clm_approval_step',
      resource_id: saved.id,
      metadata: {
        agreement_id: step.agreement_id,
        step_order: step.step_order,
      },
    });
    return { step: saved, agreement_status: agreement.status };
  }

  // ============================================================
  // Obligations
  // ============================================================

  /** Obligations of an agreement, or of the whole workspace. */
  async listObligations(orgId: string, query: any = {}) {
    const window = parsePagination(query, { defaultLimit: 20, maxLimit: 100 });
    const where: Record<string, unknown> = { organization_id: orgId };
    if (query.agreement_id) where.agreement_id = query.agreement_id;
    if (query.status) {
      where.status = requireEnum(query.status, 'status', OBLIGATION_STATUSES);
    }
    const [items, total] = await this.obligationRepo.findAndCount({
      where,
      order: { due_date: 'ASC' },
      skip: window.skip,
      take: window.take,
    });
    return {
      items,
      total,
      page: window.page,
      limit: window.limit,
      pages: Math.max(1, Math.ceil(total / window.limit)),
    };
  }

  /** Add an obligation to an agreement. */
  async createObligation(actor: any, body: any) {
    const orgId = actor.organization_id;
    requireFields(body, ['agreement_id', 'title']);
    const agreement = await this.agreementRepo.findOne({
      where: { id: body.agreement_id, organization_id: orgId },
    });
    if (!agreement) throw new NotFoundException('Agreement not found');

    const saved = await this.obligationRepo.save(
      this.obligationRepo.create({
        organization_id: orgId,
        agreement_id: agreement.id,
        title: requireString(body.title, 'title', {
          min: 2,
          max: 300,
          required: true,
        })!,
        description:
          requireString(body.description, 'description', { max: 4000 }) ?? '',
        party: requireEnum(
          body.party ?? 'internal',
          'party',
          AGREEMENT_PARTIES,
        ),
        due_date: body.due_date
          ? this.toDateString(body.due_date, 'due_date')
          : null,
        recurrence:
          requireEnum(
            body.recurrence ?? 'once',
            'recurrence',
            ['once', 'monthly', 'quarterly', 'yearly'] as const,
          ),
        status: 'pending',
        penalty_amount:
          requireNumber(body.penalty_amount, 'penalty_amount', { min: 0 }) ?? 0,
        currency:
          requireString(body.currency, 'currency', { min: 3, max: 10 }) ?? 'INR',
        owner_user_id: body.owner_user_id || actor.id || null,
        owner_name: this.actorName(actor),
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'clm.obligation_created',
      resource_type: 'clm_obligation',
      resource_id: saved.id,
      metadata: { agreement_id: agreement.id, title: saved.title },
    });
    return saved;
  }

  /** Update the status of an obligation. */
  async updateObligation(actor: any, id: string, body: any = {}) {
    const orgId = actor.organization_id;
    optionalUuid(id, 'id');
    const obligation = await this.obligationRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!obligation) throw new NotFoundException('Obligation not found');

    if (body.status !== undefined) {
      obligation.status = requireEnum(body.status, 'status', OBLIGATION_STATUSES);
    }
    if (body.due_date !== undefined) {
      obligation.due_date = body.due_date
        ? this.toDateString(body.due_date, 'due_date')
        : null;
    }
    if (body.evidence_reference !== undefined) {
      obligation.evidence_reference =
        requireString(body.evidence_reference, 'evidence_reference', {
          max: 300,
        }) ?? '';
    }
    if (body.completion_notes !== undefined) {
      obligation.completion_notes =
        requireString(body.completion_notes, 'completion_notes', {
          max: 4000,
        }) ?? '';
    }
    if (body.owner_user_id !== undefined) {
      obligation.owner_user_id = body.owner_user_id || null;
    }
    if (obligation.status === 'met') {
      obligation.completed_at = new Date();
    } else {
      obligation.completed_at = null;
    }

    const saved = await this.obligationRepo.save(obligation);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'clm.obligation_updated',
      resource_type: 'clm_obligation',
      resource_id: saved.id,
      metadata: { status: saved.status, agreement_id: saved.agreement_id },
    });
    return saved;
  }

  // ============================================================
  // Calendar and maintenance
  // ============================================================

  /**
   * Agreements that expire inside the notice window, plus the obligations
   * that are due or overdue.
   */
  async calendar(orgId: string, query: any = {}) {
    const days = parseBoundedInt(query.days, 90, 1, 730);
    const today = new Date();
    const horizon = new Date(today.getTime() + days * DAY_MS).toISOString().slice(0, 10);

    const expiring = await this.agreementRepo
      .createQueryBuilder('agreement')
      .where('agreement.organization_id = :orgId', { orgId })
      .andWhere('agreement.status IN (:...statuses)', {
        statuses: ['approved', 'active'],
      })
      .andWhere('agreement.end_date IS NOT NULL')
      .andWhere('agreement.end_date <= :horizon', { horizon })
      .orderBy('agreement.end_date', 'ASC')
      .getMany();

    const obligations = await this.obligationRepo.find({
      where: {
        organization_id: orgId,
        status: In(['pending', 'in_progress', 'overdue']),
      },
      order: { due_date: 'ASC' },
      take: 200,
    });

    const todayString = today.toISOString().slice(0, 10);
    return {
      horizon_days: days,
      expiring: expiring.map((agreement) => ({
        id: agreement.id,
        agreement_number: agreement.agreement_number,
        title: agreement.title,
        status: agreement.status,
        counterparty_name: agreement.counterparty_name,
        end_date: agreement.end_date,
        notice_period_days: agreement.notice_period_days,
        auto_renew: agreement.auto_renew,
        days_remaining: agreement.end_date
          ? Math.ceil(
              (new Date(agreement.end_date).getTime() - today.getTime()) / DAY_MS,
            )
          : null,
      })),
      due_obligations: obligations.filter(
        (obligation) =>
          obligation.due_date && obligation.due_date <= todayString,
      ),
      upcoming_obligations: obligations.filter(
        (obligation) =>
          obligation.due_date && obligation.due_date > todayString,
      ),
    };
  }

  /**
   * Expire agreements whose end date passed and flag overdue obligations.
   *
   * Safe to run repeatedly: the maintenance runner calls it hourly and an
   * interactive sweep can call it for the requesting organisation only.
   */
  async sweep(orgId?: string) {
    const today = new Date().toISOString().slice(0, 10);
    const where: Record<string, unknown> = {
      status: In(['approved', 'active']),
    };
    if (orgId) where.organization_id = orgId;

    const due = await this.agreementRepo.find({
      where: { ...where, end_date: Between('0000-01-01', today) },
    });
    let expired = 0;
    for (const agreement of due) {
      agreement.status = 'expired';
      agreement.version += 1;
      await this.agreementRepo.save(agreement);
      expired += 1;
    }

    const obligationWhere: Record<string, unknown> = {
      status: In(['pending', 'in_progress']),
      due_date: Between('0000-01-01', today),
    };
    if (orgId) obligationWhere.organization_id = orgId;
    const overdue = await this.obligationRepo.find({ where: obligationWhere });
    for (const obligation of overdue) {
      obligation.status = 'overdue';
      await this.obligationRepo.save(obligation);
    }

    return {
      expired_agreements: expired,
      overdue_obligations: overdue.length,
      ran_at: new Date().toISOString(),
    };
  }

  /** Headline contract numbers for the workspace dashboard. */
  async summary(orgId: string) {
    const byStatus = await this.agreementRepo
      .createQueryBuilder('agreement')
      .select('agreement.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('agreement.organization_id = :orgId', { orgId })
      .groupBy('agreement.status')
      .getRawMany<{ status: string; count: string }>();

    const statuses: Record<string, number> = {};
    for (const status of AGREEMENT_STATUSES) statuses[status] = 0;
    for (const row of byStatus) statuses[row.status] = Number(row.count);

    const obligations = await this.obligationRepo
      .createQueryBuilder('obligation')
      .select('obligation.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('obligation.organization_id = :orgId', { orgId })
      .groupBy('obligation.status')
      .getRawMany<{ status: string; count: string }>();

    const obligationStatuses: Record<string, number> = {};
    for (const status of OBLIGATION_STATUSES) obligationStatuses[status] = 0;
    for (const row of obligations) obligationStatuses[row.status] = Number(row.count);

    const active = await this.agreementRepo.find({
      where: { organization_id: orgId, status: 'active' },
      select: { contract_value: true, currency: true },
    });
    const committedValue = active.reduce(
      (sum, agreement) => sum + Number(agreement.contract_value || 0),
      0,
    );

    return {
      agreements: {
        total: Object.values(statuses).reduce((sum, value) => sum + value, 0),
        by_status: statuses,
      },
      obligations: {
        total: Object.values(obligationStatuses).reduce(
          (sum, value) => sum + value,
          0,
        ),
        by_status: obligationStatuses,
      },
      committed_value: Math.round(committedValue * 100) / 100,
      templates: await this.templateRepo.count({
        where: { organization_id: orgId, is_active: true },
      }),
      pending_approvals: await this.approvalRepo.count({
        where: { organization_id: orgId, status: 'pending' },
      }),
      amendments: await this.amendmentRepo.count({
        where: { organization_id: orgId },
      }),
    };
  }

  // ============================================================
  // Internals
  // ============================================================

  /** An agreement may only be activated when every guard passes. */
  private async assertActivatable(
    orgId: string,
    agreement: ClmAgreement,
  ): Promise<void> {
    if (agreement.clauses) {
      const missing = Object.entries(agreement.clauses)
        .filter(([, value]) => !String(value ?? '').trim())
        .map(([key]) => key);
      if (missing.length) {
        throw new ConflictException(
          `Answer the required clauses before activating: ${missing.join(', ')}`,
        );
      }
    }
    if (!agreement.counterparty_name) {
      throw new ConflictException(
        'Set the counterparty before activating the agreement',
      );
    }
    const steps = await this.approvalRepo.find({
      where: { agreement_id: agreement.id, organization_id: orgId },
    });
    const blocking = steps.find((step) => step.status === 'rejected');
    if (blocking) {
      throw new ConflictException(
        `Approval step ${blocking.step_order} (${blocking.label}) was rejected`,
      );
    }
    const pending = steps.find((step) => step.status === 'pending');
    if (pending) {
      throw new ConflictException(
        `Approval step ${pending.step_order} (${pending.label}) is still pending`,
      );
    }
  }

  /** Server-side agreement number: `AGR-<YYYY>-<sequence>`. */
  private async nextAgreementNumber(orgId: string): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `AGR-${year}-`;
    const latest = await this.agreementRepo
      .createQueryBuilder('agreement')
      .where('agreement.organization_id = :orgId', { orgId })
      .andWhere('agreement.agreement_number LIKE :prefix', { prefix: `${prefix}%` })
      .orderBy('agreement.agreement_number', 'DESC')
      .getOne();
    let sequence = 1;
    if (latest?.agreement_number) {
      const parsed = Number(latest.agreement_number.slice(prefix.length));
      if (Number.isFinite(parsed) && parsed > 0) sequence = parsed + 1;
    }
    return `${prefix}${String(sequence).padStart(4, '0')}`;
  }

  /** Normalise the clause library of a template. */
  private normalizeClauses(raw: unknown): ClmTemplate['clauses'] {
    if (!Array.isArray(raw)) return [];
    return raw.slice(0, 60).map((clause: any, index: number) => ({
      key:
        requireString(clause?.key, `clauses[${index}].key`, {
          min: 1,
          max: 80,
        }) ?? `clause_${index + 1}`,
      title:
        requireString(clause?.title, `clauses[${index}].title`, {
          min: 1,
          max: 200,
        }) ?? `Clause ${index + 1}`,
      body:
        requireString(clause?.body, `clauses[${index}].body`, {
          max: 8000,
        }) ?? '',
      required: clause?.required === true,
    }));
  }

  private toDateString(value: unknown, field: string): string {
    const date = value instanceof Date ? value : new Date(String(value));
    if (!Number.isFinite(date.getTime())) {
      throw new BadRequestException(`${field} must be a valid date`);
    }
    return date.toISOString().slice(0, 10);
  }

  private addDays(base: Date, days: number): string {
    return new Date(base.getTime() + days * DAY_MS).toISOString().slice(0, 10);
  }

  private actorName(actor: any): string {
    return (
      [actor?.first_name, actor?.last_name].filter(Boolean).join(' ').trim() ||
      'Workspace member'
    );
  }
}
