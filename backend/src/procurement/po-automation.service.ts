import { BadRequestException, ConflictException, ForbiddenException, HttpException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DataSource, In } from 'typeorm';
import { AuditLog } from '../audit/entities/audit-log.entity';
import { PlatformFlagsService } from '../platform-flags/platform-flags.service';
import { PoAutomationJob } from './entities/po-automation-job.entity';
import { ProcurementService } from './procurement.service';
import { User } from '../iam/entities/user.entity';
import { PurchaseOrder } from './entities/purchase-order.entity';

const MAX_ATTEMPTS = 5;
const LEASE_MS = 5 * 60_000;

@Injectable()
export class PoAutomationService {
  private readonly logger = new Logger(PoAutomationService.name);
  constructor(private readonly db: DataSource, private readonly flags: PlatformFlagsService,
    private readonly procurement: ProcurementService) {}

  async list(org: string, page = 1) {
    if (!org || !Number.isInteger(page) || page < 1 || page > 100000)
      throw new BadRequestException('Invalid automation page');
    const [jobs, total] = await this.db.getRepository(PoAutomationJob).findAndCount({
      where: { organization_id: org }, order: { created_at: 'DESC', id: 'DESC' },
      skip: (page - 1) * 50, take: 50,
    });
    const enabled = await this.flags.isEnforcedEnabled('instant_po_generation');
    return { items: jobs, total, page, enabled };
  }

  async retry(org: string, id: string, actor: string) {
    return this.db.transaction(async manager => {
      const repo = manager.getRepository(PoAutomationJob);
      const job = await repo.findOne({ where: { id, organization_id: org } });
      if (!job) throw new NotFoundException('Automation job not found');
      const result = await repo.update({ id, organization_id: org, status: 'failed' }, {
        status: 'pending', attempts: 0, retry_at: null, lease_until: null, lease_token: null, error_code: null,
      });
      if (!result.affected) throw new ConflictException('Only failed automation jobs can be retried');
      await manager.getRepository(AuditLog).save({ organization_id: org, actor_user_id: actor,
        action: 'po.automation.retry', resource_type: 'quote', resource_id: job.quote_id,
        metadata: { job_id: id } });
      return { id, status: 'pending' };
    });
  }

  async sweep(): Promise<boolean> {
    if (!await this.flags.isEnforcedEnabled('instant_po_generation')) return true;
    const repo = this.db.getRepository(PoAutomationJob);
    const now = new Date();
    // A worker may have stopped after its final claim. Make that state actionable.
    await repo.createQueryBuilder().update().set({
      status: 'failed', error_code: 'lease_expired', lease_token: null, lease_until: null,
    }).where('status = :running AND lease_until <= :now AND attempts >= :max',
      { running: 'running', now, max: MAX_ATTEMPTS }).execute();
    const due = await repo.createQueryBuilder('j')
      .where('j.attempts < :max', { max: MAX_ATTEMPTS })
      .andWhere('((j.status = :pending AND (j.retry_at IS NULL OR j.retry_at <= :now)) OR (j.status = :running AND j.lease_until <= :now))',
        { pending: 'pending', running: 'running', now })
      .orderBy('j.created_at', 'ASC').addOrderBy('j.id', 'ASC').take(25).getMany();
    let ok = true;
    for (const job of due) {
      const token = randomUUID();
      const claim = await repo.createQueryBuilder().update().set({
        status: 'running', attempts: () => 'attempts + 1', lease_token: token,
        lease_until: new Date(Date.now() + LEASE_MS), retry_at: null,
      }).where('id = :id AND attempts < :max AND ((status = :pending AND (retry_at IS NULL OR retry_at <= :now)) OR (status = :running AND lease_until <= :now))',
        { id: job.id, max: MAX_ATTEMPTS, pending: 'pending', running: 'running', now }).execute();
      if (!claim.affected) continue;
      const claimed = await repo.findOne({ where: { id: job.id, lease_token: token } });
      if (!claimed) continue;
      const attempts = claimed.attempts;
      try {
        if (!await this.flags.isEnforcedEnabled('instant_po_generation')) {
          await repo.update({ id: job.id, lease_token: token }, {
            status: 'pending', attempts: () => 'attempts - 1', lease_token: null, lease_until: null,
          });
          break;
        }
        // Reconcile a PO committed before a worker stopped, even if the actor's
        // access has since changed. New orders require current buyer permission.
        let po = await this.db.getRepository(PurchaseOrder).findOne({
          where: { organization_id: job.organization_id, quote_id: job.quote_id },
        });
        if (!po) {
          const actor = await this.db.getRepository(User).findOne({
            where: { id: job.actor_id, organization_id: job.organization_id, status: 'active',
              role: In(['owner', 'super_admin', 'workspace_owner', 'org_admin', 'procurement_manager']) },
            select: ['id'],
          });
          if (!actor) throw new ForbiddenException('Buyer no longer has permission');
          // The existing workflow locks the accepted quote and enforces a unique PO per quote.
          po = await this.procurement.createPoFromQuote(job.organization_id, { quote_id: job.quote_id }, job.actor_id);
        }
        await repo.update({ id: job.id, lease_token: token }, {
          status: 'completed', purchase_order_id: po.id, error_code: null, lease_token: null, lease_until: null,
        });
      } catch (error) {
        ok = false;
        const permanent = error instanceof HttpException && error.getStatus() < 500 && error.getStatus() !== 429;
        this.logger.warn(
          `PO automation job ${job.id} ${permanent ? 'rejected' : 'failed'} (attempt ${attempts}): ${error instanceof Error ? error.message : 'unknown error'}`,
        );
        const failed = permanent || attempts >= MAX_ATTEMPTS;
        await repo.update({ id: job.id, lease_token: token }, {
          status: failed ? 'failed' : 'pending',
          retry_at: failed ? null : new Date(Date.now() + Math.min(900_000, 30_000 * 2 ** (attempts - 1))),
          error_code: permanent ? 'workflow_rejected' : 'processing_failed',
          lease_token: null, lease_until: null,
        });
      }
    }
    return ok;
  }
}
