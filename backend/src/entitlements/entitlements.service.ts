import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, MoreThan, Repository } from 'typeorm';
import { Subscription } from '../subscription/entities/subscription.entity';
import { PLAN_LIMITS } from '../subscription/plan-catalog';
import { Product } from '../catalog/entities/product.entity';
import { User } from '../iam/entities/user.entity';
import { Document } from '../document/entities';
import { ProductImage } from '../catalog/entities/product-image.entity';
import { Invitation } from '../auth/entities/invitation.entity';
import { PLATFORM_ORGANIZATION_ID } from '../admin/platform-team.constants';

interface PlanLimits {
  max_products: number;
  max_inquiries: number;
  max_team_members: number;
  max_storage_mb: number;
}

const FREE_LIMITS = PLAN_LIMITS.free as PlanLimits;

/**
 * Enforces the plan limits that were previously only defined in the plan
 * catalogue. Counts are computed from live rows, so stale `subscriptions.usage`
 * values cannot be used to exceed a plan. `-1` means unlimited.
 *
 * A paid plan only counts while it is active and unexpired; an expired or
 * cancelled subscription falls back to the free limits. Custom plans created
 * by the platform use their persisted `limits` instead of the base catalogue.
 */
@Injectable()
export class EntitlementsService {
  constructor(
    @InjectRepository(Subscription)
    private readonly subRepo: Repository<Subscription>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Document)
    private readonly documentRepo: Repository<Document>,
    @InjectRepository(ProductImage)
    private readonly productImageRepo: Repository<ProductImage>,
    @InjectRepository(Invitation)
    private readonly invitationRepo: Repository<Invitation>,
  ) {}

  private isActive(sub: Subscription): boolean {
    const status = String(sub.status || '').toLowerCase();
    if (!['active', 'trial'].includes(status)) return false;
    if (sub.end_date) {
      const end = new Date(`${sub.end_date}T23:59:59.999Z`).getTime();
      if (Number.isFinite(end) && end < Date.now()) return false;
    }
    return true;
  }

  private customLimits(sub: Subscription): PlanLimits {
    const raw = (sub.limits || {}) as Partial<PlanLimits>;
    const limits = { ...FREE_LIMITS };
    for (const key of Object.keys(FREE_LIMITS) as (keyof PlanLimits)[]) {
      const value = Number(raw[key]);
      if (Number.isFinite(value) && value >= -1) {
        limits[key] = value;
      }
    }
    return limits;
  }

  private async resolve(
    orgId: string,
    manager?: EntityManager,
  ): Promise<{ plan: string; limits: PlanLimits }> {
    // The internal platform tenant is managed through Platform Team and must
    // never be limited by a customer plan.
    if (orgId === PLATFORM_ORGANIZATION_ID) {
      return { plan: 'enterprise', limits: PLAN_LIMITS.enterprise };
    }
    const sub = await (manager ? manager.getRepository(Subscription) : this.subRepo).findOne({
      where: { organization_id: orgId },
      ...(manager?.connection.options.type === 'postgres'
        ? { lock: { mode: 'pessimistic_read' as const } } : {}),
    });
    if (!sub || sub.plan === 'free' || !this.isActive(sub)) {
      return { plan: 'free', limits: FREE_LIMITS };
    }
    if (PLAN_LIMITS[sub.plan]) {
      return { plan: sub.plan, limits: PLAN_LIMITS[sub.plan] };
    }
    // A platform-defined custom plan keeps the limits stored with it.
    return { plan: sub.plan, limits: this.customLimits(sub) };
  }

  async getPlan(orgId: string): Promise<string> {
    return (await this.resolve(orgId)).plan;
  }

  async getLimits(orgId: string): Promise<PlanLimits> {
    return (await this.resolve(orgId)).limits;
  }

  async assertCanAddProduct(orgId: string, additional = 1, manager?: EntityManager): Promise<void> {
    const { plan, limits } = await this.resolve(orgId, manager);
    const limit = limits.max_products;
    if (limit === -1) return;
    // Archived products do not consume the listing allowance; only live
    // listings count.
    const count = await (manager ? manager.getRepository(Product) : this.productRepo).count({
      where: { organization_id: orgId, is_active: true },
    });
    if (count + additional > limit) {
      throw new ForbiddenException(
        `The ${plan} plan allows ${limit} products. Archive a product or upgrade your plan to add more.`,
      );
    }
  }

  async assertCanAddTeamMember(orgId: string, additional = 1, manager?: EntityManager): Promise<void> {
    const { plan, limits } = await this.resolve(orgId, manager);
    const limit = limits.max_team_members;
    if (limit === -1) return;
    const count = await (manager ? manager.getRepository(User) : this.userRepo).count({
      where: { organization_id: orgId },
    });
    if (count + additional > limit) {
      throw new ForbiddenException(
        `The ${plan} plan allows ${limit} team member${limit === 1 ? '' : 's'}. Upgrade your plan to invite more people.`,
      );
    }
  }

  /** Seats include people who already accepted plus invites still pending. */
  async assertCanInvite(orgId: string, additional = 1, manager?: EntityManager): Promise<void> {
    const { plan, limits } = await this.resolve(orgId, manager);
    const limit = limits.max_team_members;
    if (limit === -1) return;
    const [members, pending] = await Promise.all([
      (manager ? manager.getRepository(User) : this.userRepo).count({ where: { organization_id: orgId } }),
      (manager ? manager.getRepository(Invitation) : this.invitationRepo).count({
        where: { organization_id: orgId, status: 'pending', expires_at: MoreThan(new Date()) },
      }),
    ]);
    if (members + pending + additional > limit) {
      throw new ForbiddenException(
        `The ${plan} plan allows ${limit} team member${limit === 1 ? '' : 's'} including pending invites. Upgrade your plan to invite more people.`,
      );
    }
  }

  async assertStorageAvailable(
    orgId: string,
    additionalMb: number,
  ): Promise<void> {
    const { plan, limits } = await this.resolve(orgId);
    const limitMb = limits.max_storage_mb;
    if (limitMb === -1 || !additionalMb || additionalMb <= 0) return;
    const [documents, images] = await Promise.all([
      this.documentRepo
        .createQueryBuilder('doc')
        .select('COALESCE(SUM(doc.file_size_mb), 0)', 'used')
        .where('doc.organization_id = :orgId', { orgId })
        .andWhere('doc.is_active = true')
        .getRawOne<{ used: string }>(),
      this.productImageRepo
        .createQueryBuilder('image')
        .innerJoin('image.product', 'product')
        .select('COALESCE(SUM(image.size_bytes), 0)', 'bytes')
        .where('product.organization_id = :orgId', { orgId })
        .andWhere('product.is_active = true')
        .andWhere('image.is_active = true')
        .getRawOne<{ bytes: string }>(),
    ]);
    // Storage is documents plus listing images, matching subscription usage.
    const usedMb =
      Number(documents?.used || 0) + Number(images?.bytes || 0) / 1_048_576;
    if (usedMb + additionalMb > limitMb) {
      throw new ForbiddenException(
        `The ${plan} plan includes ${limitMb} MB of document storage (${usedMb.toFixed(1)} MB used). Delete files or upgrade your plan.`,
      );
    }
  }
}
