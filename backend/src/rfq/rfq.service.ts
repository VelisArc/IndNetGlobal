import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RfqRequest } from './entities/rfq-request.entity.js';
import { Quote } from './entities/quote.entity.js';

@Injectable()
export class RfqService {
  constructor(
    @InjectRepository(RfqRequest)
    private readonly rfqRepository: Repository<RfqRequest>,
    @InjectRepository(Quote)
    private readonly quoteRepository: Repository<Quote>,
  ) {}

  async findAllRfqs() {
    return this.rfqRepository.find({ relations: ['buyer_organization', 'supplier_organization'], order: { created_at: 'DESC' } });
  }

  async findRfqById(id: string) {
    return this.rfqRepository.findOne({ where: { id }, relations: ['buyer_organization', 'supplier_organization'] });
  }

  async createRfq(data: Partial<RfqRequest>) {
    const rfq = this.rfqRepository.create(data);
    return this.rfqRepository.save(rfq);
  }

  async updateRfq(id: string, data: Partial<RfqRequest>) {
    await this.rfqRepository.update(id, data);
    return this.findRfqById(id);
  }

  async findAllQuotes() {
    return this.quoteRepository.find({ relations: ['rfq', 'supplier_organization'], order: { created_at: 'DESC' } });
  }

  async findQuoteById(id: string) {
    return this.quoteRepository.findOne({ where: { id }, relations: ['rfq', 'supplier_organization'] });
  }

  async findQuotesByRfq(rfqId: string) {
    return this.quoteRepository.find({ where: { rfq_id: rfqId }, relations: ['supplier_organization'] });
  }

  async createQuote(data: Partial<Quote>) {
    const quote = this.quoteRepository.create(data);
    return this.quoteRepository.save(quote);
  }

  async updateQuote(id: string, data: Partial<Quote>) {
    await this.quoteRepository.update(id, data);
    return this.findQuoteById(id);
  }
}
