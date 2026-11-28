import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Request } from 'express';
import { Repository } from 'typeorm';
import { Tenant } from '../entities/tenant.entity';

type TenantScopedRequest = Request & {
  user?: {
    organization_id?: string;
    organizationId?: string;
  };
  organizationId?: string;
};

/** Resolves tenant IDs to their owning organization before tenant data is read. */
@Injectable()
export class TenantOwnershipGuard implements CanActivate {
  constructor(
    @InjectRepository(Tenant)
    private readonly tenantRepo: Repository<Tenant>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<TenantScopedRequest>();
    const params = request.params as Record<string, string | undefined>;
    const isTenantDetailRoute = /\/tenants\/[^/]+\/?$/.test(request.path);
    const tenantId = params.tenantId || (isTenantDetailRoute ? params.id : undefined);

    if (!tenantId) return true;

    const tenant = await this.tenantRepo.findOne({
      select: { id: true, organization_id: true },
      where: { id: tenantId },
    });
    const organizationId =
      request.organizationId ||
      request.user?.organization_id ||
      request.user?.organizationId;

    if (!tenant || !organizationId || tenant.organization_id !== organizationId) {
      throw new ForbiddenException('Tenant is outside the active organization');
    }

    return true;
  }
}
