import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Like } from 'typeorm';
import { GeoListing } from './entities/geo-listing.entity.js';

@Injectable()
export class GeoService {
  constructor(
    @InjectRepository(GeoListing)
    private readonly geoRepository: Repository<GeoListing>,
  ) {}

  async findAll() { return this.geoRepository.find({ order: { created_at: 'DESC' } }); }

  async findById(id: string) { return this.geoRepository.findOne({ where: { id } }); }

  async search(filters: { country?: string; state?: string; district?: string; city?: string; listing_type?: string; usage_type?: string }) {
    const where: any = {};
    if (filters.country) where.country = filters.country;
    if (filters.state) where.state = filters.state;
    if (filters.district) where.district = filters.district;
    if (filters.city) where.city = filters.city;
    if (filters.listing_type) where.listing_type = filters.listing_type;
    if (filters.usage_type) where.usage_type = filters.usage_type;
    return this.geoRepository.find({ where, order: { created_at: 'DESC' } });
  }

  async create(data: Partial<GeoListing>) { return this.geoRepository.save(this.geoRepository.create(data)); }
  async update(id: string, data: Partial<GeoListing>) { await this.geoRepository.update(id, data); return this.findById(id); }
  async remove(id: string) { return this.geoRepository.delete(id); }
}
