import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Document } from './entities/document.entity.js';

@Injectable()
export class DocumentService {
  constructor(
    @InjectRepository(Document)
    private readonly docRepository: Repository<Document>,
  ) {}

  async findAll() { return this.docRepository.find({ relations: ['organization'], order: { created_at: 'DESC' } }); }
  async findByOrg(orgId: string) { return this.docRepository.find({ where: { org_id: orgId }, relations: ['organization'] }); }
  async findById(id: string) { return this.docRepository.findOne({ where: { id }, relations: ['organization'] }); }
  async create(data: Partial<Document>) { return this.docRepository.save(this.docRepository.create(data)); }
  async update(id: string, data: Partial<Document>) { await this.docRepository.update(id, data); return this.findById(id); }
  async remove(id: string) { return this.docRepository.delete(id); }
}
