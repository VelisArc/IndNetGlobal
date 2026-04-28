import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BomItem } from './entities/bom-item.entity.js';

@Injectable()
export class BomService {
  constructor(
    @InjectRepository(BomItem)
    private readonly bomRepository: Repository<BomItem>,
  ) {}

  async findAll() { return this.bomRepository.find({ relations: ['organization'], order: { created_at: 'DESC' } }); }
  async findByOrg(orgId: string) { return this.bomRepository.find({ where: { org_id: orgId }, relations: ['organization'] }); }
  async findByProject(projectName: string) { return this.bomRepository.find({ where: { project_name: projectName }, relations: ['organization'] }); }
  async findById(id: string) { return this.bomRepository.findOne({ where: { id }, relations: ['organization'] }); }
  async create(data: Partial<BomItem>) { return this.bomRepository.save(this.bomRepository.create(data)); }
  async update(id: string, data: Partial<BomItem>) { await this.bomRepository.update(id, data); return this.findById(id); }
  async remove(id: string) { return this.bomRepository.delete(id); }
}
