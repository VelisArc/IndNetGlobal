import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PermissionPolicy } from '../entities/permission-policy.entity';

@Injectable()
export class PermissionPolicyRepository {
  constructor(
    @InjectRepository(PermissionPolicy)
    private readonly repository: Repository<PermissionPolicy>,
  ) {}

  async findByOrg(orgId: string): Promise<PermissionPolicy[]> {
    return this.repository.find({
      where: { organization_id: orgId, is_active: true },
      order: { priority: 'ASC' },
    });
  }

  async findById(id: string, orgId: string): Promise<PermissionPolicy | null> {
    return this.repository.findOne({
      where: { id, organization_id: orgId },
    });
  }

  async create(data: Partial<PermissionPolicy>): Promise<PermissionPolicy> {
    return this.repository.save(this.repository.create(data));
  }

  async update(id: string, data: Partial<PermissionPolicy>): Promise<PermissionPolicy> {
    await this.repository.update(id, data);
    return this.findById(id, data.organization_id!);
  }

  async delete(id: string): Promise<void> {
    await this.repository.softDelete(id);
  }

  async evaluatePolicy(
    orgId: string,
    resourceType: string,
    action: string,
    principalTypes: string[],
  ): Promise<{ effect: 'allow' | 'deny'; policies: PermissionPolicy[] } | null> {
    const policies = await this.repository
      .createQueryBuilder('policy')
      .where('policy.organization_id = :orgId', { orgId })
      .andWhere('policy.is_active = true')
      .andWhere('policy.priority >= 0')
      .getQuery()
      .setParameters({ orgId });

    // Build query to match resource types and actions
    const matchingPolicies = await this.repository
      .createQueryBuilder('policy')
      .where('policy.organization_id = :orgId', { orgId })
      .andWhere('policy.is_active = true')
      .andWhere('policy.conditions->>\'resource_types\' ILIKE :resourceType', {
        orgId,
        resourceType: `%${resourceType}%`,
      })
      .andWhere('policy.conditions->>\'actions\' ILIKE :action', { action: `%${action}%` })
      .orderBy('policy.priority', 'ASC')
      .getMany();

    if (matchingPolicies.length === 0) return null;

    const allowPolicy = matchingPolicies.find(p => p.effect.allow.length > 0);
    const denyPolicy = matchingPolicies.find(p => p.effect.deny.length > 0);

    if (denyPolicy && (allowPolicy ? denyPolicy.priority < allowPolicy.priority : true)) {
      return { effect: 'deny', policies: [denyPolicy] };
    }
    if (allowPolicy) {
      return { effect: 'allow', policies: [allowPolicy] };
    }

    return null;
  }

  async getEffect(
    orgId: string,
    principalId: string,
    resourceType: string,
    action: string,
  ): Promise<{ effect: 'allow' | 'deny'; policy: PermissionPolicy | null }> {
    const result = await this.evaluatePolicy(orgId, resourceType, action, ['user']);
    if (result) {
      return { effect: result.effect, policy: result.policies[0] };
    }
    return { effect: 'deny', policy: null };
  }
}