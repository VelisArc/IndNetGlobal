import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from './entities/audit-log.entity.js';

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly auditRepository: Repository<AuditLog>,
  ) {}

  async log(data: { user_id: string; org_id?: string; action: string; entity_type: string; entity_id?: string; details?: string }) {
    return this.auditRepository.save(this.auditRepository.create(data));
  }

  async findAll() { return this.auditRepository.find({ order: { created_at: 'DESC' }, take: 200 }); }
  async findByOrg(orgId: string) { return this.auditRepository.find({ where: { org_id: orgId }, order: { created_at: 'DESC' }, take: 100 }); }
  async findByUser(userId: string) { return this.auditRepository.find({ where: { user_id: userId }, order: { created_at: 'DESC' }, take: 100 }); }
}
