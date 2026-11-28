import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LandListingEntity } from '../entities/land-listing.entity';

export interface GeoSearchRequest {
  organization_id: string;
  user_id: string;
  query: string;
  search_type: string;
  location?: { lat: number; lng: number };
  radius_km?: number;
  bbox?: number[];
  filters?: Record<string, any>;
  page: number;
  limit: number;
}

@Injectable()
export class GeoSearchService {
  constructor(@InjectRepository(LandListingEntity) private readonly listingRepository: Repository<LandListingEntity>) {}

  async search(params: GeoSearchRequest): Promise<{ items: LandListingEntity[]; total: number }> {
    const page = Math.max(1, Math.floor(params.page || 1));
    const limit = Math.min(100, Math.max(1, Math.floor(params.limit || 20)));
    const query = this.listingRepository.createQueryBuilder('listing')
      .where('listing.organization_id = :organizationId', { organizationId: params.organization_id })
      .andWhere('listing.status = :status', { status: 'active' });

    const term = params.query?.trim();
    if (term) query.andWhere(
      '(listing.title ILIKE :term OR listing.description ILIKE :term OR listing.city ILIKE :term OR listing.state ILIKE :term OR listing.address_line1 ILIKE :term)',
      { term: `%${term}%` },
    );

    if (params.location && Number.isFinite(params.location.lat) && Number.isFinite(params.location.lng)) {
      const radius = Math.min(500, Math.max(0, params.radius_km ?? 50));
      query.andWhere(
        `(6371 * acos(LEAST(1, GREATEST(-1, cos(radians(:lat)) * cos(radians(listing.location_lat)) * cos(radians(listing.location_lng) - radians(:lng)) + sin(radians(:lat)) * sin(radians(listing.location_lat)))))) <= :radius`,
        { lat: params.location.lat, lng: params.location.lng, radius },
      );
    }

    if (params.bbox?.length === 4 && params.bbox.every(Number.isFinite)) {
      const [minLng, minLat, maxLng, maxLat] = params.bbox;
      query.andWhere('listing.location_lng BETWEEN :minLng AND :maxLng AND listing.location_lat BETWEEN :minLat AND :maxLat', { minLng, minLat, maxLng, maxLat });
    }

    const filters = params.filters || {};
    if (filters.listing_type) query.andWhere('listing.listing_type = :listingType', { listingType: filters.listing_type });
    if (filters.zone_type) query.andWhere('listing.zone_type = :zoneType', { zoneType: filters.zone_type });
    if (filters.state) query.andWhere('listing.state ILIKE :state', { state: `%${filters.state}%` });
    if (filters.city) query.andWhere('listing.city ILIKE :city', { city: `%${filters.city}%` });

    const [items, total] = await query.orderBy('listing.is_featured', 'DESC')
      .addOrderBy('listing.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total };
  }
}
