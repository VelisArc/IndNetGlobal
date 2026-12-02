import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { RoleTemplate } from '../entities/role-template.entity';

@Injectable()
export class RoleTemplateRepository {
  constructor(
    @InjectRepository(RoleTemplate)
    private readonly repository: Repository<RoleTemplate>,
  ) {}

  async findByOrg(orgId: string): Promise<RoleTemplate[]> {
    return this.repository.find({
      where: { organization_id: orgId, is_active: true },
      order: { name: 'ASC' },
    });
  }

  async findById(id: string, orgId: string): Promise<RoleTemplate | null> {
    return this.repository.findOne({
      where: { id, organization_id: orgId },
    });
  }

  async findByCode(code: string, orgId: string): Promise<RoleTemplate | null> {
    return this.repository.findOne({
      where: { code, organization_id: orgId },
    });
  }

  async create(data: Partial<RoleTemplate>): Promise<RoleTemplate> {
    return this.repository.save(this.repository.create(data));
  }

  async update(id: string, data: Partial<RoleTemplate>): Promise<RoleTemplate> {
    await this.repository.update(id, data);
    return this.findById(id, data.organization_id!);
  }

  async delete(id: string): Promise<void> {
    await this.repository.softDelete(id);
  }

  async findUserTemplates(userId: string, orgId: string): Promise<string[]> {
    // Return template codes the user has access to
    return this.repository
      .createQueryBuilder('template')
      .where('template.organization_id = :orgId', { orgId })
      .andWhere(':userId = ANY(template.permissions)', { userId })
      .getRawMany<string>();
  }

  async countByOrg(orgId: string): Promise<number> {
    return this.repository.count({ where: { organization_id: orgId } });
  }
}