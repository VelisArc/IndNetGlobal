import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PurchaseOrder } from './entities/purchase-order.entity.js';
import { ApprovalRequest } from './entities/approval-request.entity.js';

@Injectable()
export class ProcurementService {
  constructor(
    @InjectRepository(PurchaseOrder)
    private readonly poRepository: Repository<PurchaseOrder>,
    @InjectRepository(ApprovalRequest)
    private readonly approvalRepository: Repository<ApprovalRequest>,
  ) {}

  async findAllPOs() { return this.poRepository.find({ relations: ['buyer_organization', 'supplier_organization'], order: { created_at: 'DESC' } }); }
  async findPOById(id: string) { return this.poRepository.findOne({ where: { id }, relations: ['buyer_organization', 'supplier_organization'] }); }
  async createPO(data: Partial<PurchaseOrder>) { return this.poRepository.save(this.poRepository.create(data)); }
  async updatePO(id: string, data: Partial<PurchaseOrder>) { await this.poRepository.update(id, data); return this.findPOById(id); }

  async findAllApprovals() { return this.approvalRepository.find({ relations: ['organization'], order: { created_at: 'DESC' } }); }
  async findApprovalsByOrg(orgId: string) { return this.approvalRepository.find({ where: { org_id: orgId }, relations: ['organization'] }); }
  async createApproval(data: Partial<ApprovalRequest>) { return this.approvalRepository.save(this.approvalRepository.create(data)); }
  async updateApproval(id: string, data: Partial<ApprovalRequest>) { await this.approvalRepository.update(id, data); return this.approvalRepository.findOne({ where: { id } }); }
}
