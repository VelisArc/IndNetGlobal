import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { DataSource, EntityManager, In } from 'typeorm';
import { isUniqueViolation } from '../utils/db-error.util';
import { GeoEntity, GeoListing, GeoRoutePlan, GeoRoutePlanEvent, GeoRoutePoint, GeoRouteSnapshot, GeoRouteStop } from './entities';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_STOPS = 12;

function point(value: any): GeoRoutePoint {
  if (!value || typeof value.lat !== 'number' || typeof value.lng !== 'number' ||
      !Number.isFinite(value.lat) || !Number.isFinite(value.lng) ||
      Math.abs(value.lat) > 90 || Math.abs(value.lng) > 180) {
    throw new BadRequestException('Valid numeric origin coordinates are required');
  }
  return { lat: value.lat, lng: value.lng };
}

export function routeDistance(a: GeoRoutePoint, b: GeoRoutePoint): number {
  const rad = (n: number) => n * Math.PI / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  const bounded = Math.min(1, Math.max(0, h));
  return 6371 * 2 * Math.atan2(Math.sqrt(bounded), Math.sqrt(1 - bounded));
}

export function optimizeRoute(origin: GeoRoutePoint, stops: GeoRouteStop[], roundTrip: boolean): GeoRouteSnapshot {
  const length = (ordered: GeoRouteStop[]) => {
    let total = 0;
    let previous: GeoRoutePoint = origin;
    for (const stop of ordered) { total += routeDistance(previous, stop); previous = stop; }
    return total + (roundTrip ? routeDistance(previous, origin) : 0);
  };
  const original = length(stops);
  const remaining = [...stops];
  const nearest: GeoRouteStop[] = [];
  let previous = origin;
  while (remaining.length) {
    let best = 0;
    for (let i = 1; i < remaining.length; i++) {
      if (routeDistance(previous, remaining[i]) < routeDistance(previous, remaining[best])) best = i;
    }
    const [next] = remaining.splice(best, 1);
    nearest.push(next);
    previous = next;
  }
  let ordered = length(nearest) < original ? nearest : [...stops];
  let bestLength = length(ordered);
  for (let pass = 0; pass < 50; pass++) {
    let improved = false;
    for (let i = 0; i < ordered.length - 1 && !improved; i++) {
      for (let j = i + 1; j < ordered.length; j++) {
        const candidate = [...ordered.slice(0, i), ...ordered.slice(i, j + 1).reverse(), ...ordered.slice(j + 1)];
        const distance = length(candidate);
        if (distance < bestLength - 1e-9) {
          ordered = candidate; bestLength = distance; improved = true; break;
        }
      }
    }
    if (!improved) break;
  }
  const round = (n: number) => Math.round(n * 100) / 100;
  return { origin, return_to_origin: roundTrip, stops: ordered, distance_km: round(bestLength),
    original_distance_km: round(original), method: 'haversine_2opt_v1' };
}

@Injectable()
export class GeoRoutePlanService {
  constructor(private readonly db: DataSource) {}

  private workspace(org: string) {
    if (!org) throw new BadRequestException('Workspace required');
  }

  private input(body: any) {
    if (!body || !Array.isArray(body.listing_ids) || body.listing_ids.length < 2 ||
        body.listing_ids.length > MAX_STOPS ||
        body.listing_ids.some((id: unknown) => typeof id !== 'string' || !UUID.test(id))) {
      throw new BadRequestException('Select between 2 and 12 valid listings');
    }
    const ids = (body.listing_ids as string[]).map((id) => id.toLowerCase());
    if (new Set(ids).size !== ids.length) throw new BadRequestException('Duplicate listings are not allowed');
    if (typeof body.return_to_origin !== 'boolean') throw new BadRequestException('Return to origin must be specified');
    return { origin: point(body.origin), listing_ids: ids, return_to_origin: body.return_to_origin as boolean };
  }

  private name(value: unknown) {
    if (typeof value !== 'string' || !value.trim() || value.trim().length > 160) {
      throw new BadRequestException('A route name of up to 160 characters is required');
    }
    return value.trim();
  }

  private async calculate(manager: EntityManager, org: string, input: ReturnType<GeoRoutePlanService['input']>) {
    const listings = await manager.getRepository(GeoListing).find({
      where: { id: In(input.listing_ids), organization_id: org, status: 'active' },
      relations: ['geo_entity'],
    });
    const byId = new Map(listings.map((listing) => [listing.id.toLowerCase(), listing]));
    const stops: GeoRouteStop[] = input.listing_ids.map((id) => {
      const listing = byId.get(id);
      const place = listing?.geo_entity;
      if (!listing || !place?.is_active || place.center_lat == null || place.center_lng == null) {
        throw new BadRequestException('One or more listings are unavailable or lack active coordinates');
      }
      const lat = Number(place.center_lat), lng = Number(place.center_lng);
      point({ lat, lng });
      return { listing_id: listing.id, title: listing.title, location_name: place.name, lat, lng };
    });
    return optimizeRoute(input.origin, stops, input.return_to_origin);
  }

  async eligible(org: string, page = 1, q = '') {
    this.workspace(org);
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000 || typeof q !== 'string' || q.length > 200) {
      throw new BadRequestException('Invalid listing search');
    }
    const qb = this.db.getRepository(GeoListing).createQueryBuilder('l')
      .innerJoin(GeoEntity, 'g', 'g.id = l.geo_entity_id')
      .select(['l.id AS id', 'l.title AS title', 'g.name AS location_name', 'g.center_lat AS lat', 'g.center_lng AS lng'])
      .where('l.organization_id = :org AND l.status = :status AND g.is_active = :active', { org, status: 'active', active: true })
      .andWhere('g.center_lat BETWEEN -90 AND 90 AND g.center_lng BETWEEN -180 AND 180');
    if (q.trim()) {
      const escaped = q.trim().toLowerCase().replace(/[\\%_]/g, '\\$&');
      qb.andWhere("LOWER(l.title) LIKE :q ESCAPE '\\'", { q: `%${escaped}%` });
    }
    const total = await qb.getCount();
    const rows = await qb.orderBy('l.title', 'ASC').addOrderBy('l.id', 'ASC').offset((page - 1) * 50).limit(50).getRawMany();
    return { items: rows.map((r) => ({ ...r, lat: Number(r.lat), lng: Number(r.lng) })), total, page, pages: Math.ceil(total / 50) };
  }

  async preview(org: string, body: any) {
    this.workspace(org);
    return this.calculate(this.db.manager, org, this.input(body));
  }

  async list(org: string, status = 'active', page = 1) {
    this.workspace(org);
    if (!['active', 'archived'].includes(status) || !Number.isSafeInteger(page) || page < 1 || page > 100000) {
      throw new BadRequestException('Invalid plan filter');
    }
    const [items, total] = await this.db.getRepository(GeoRoutePlan).findAndCount({
      where: { organization_id: org, status }, order: { updated_at: 'DESC', id: 'DESC' },
      skip: (page - 1) * 25, take: 25,
    });
    return { items, total, page, pages: Math.ceil(total / 25) };
  }

  async detail(org: string, id: string) {
    this.workspace(org);
    const plan = await this.db.getRepository(GeoRoutePlan).findOneBy({ id, organization_id: org });
    if (!plan) throw new NotFoundException('Route plan not found');
    const events = await this.db.getRepository(GeoRoutePlanEvent).find({
      where: { plan_id: id }, order: { plan_version: 'DESC' }, take: 100,
    });
    return { plan, events };
  }

  async create(org: string, actor: string, body: any) {
    this.workspace(org);
    const input = this.input(body), name = this.name(body.name);
    if (typeof body.client_request_id !== 'string' || !UUID.test(body.client_request_id)) {
      throw new BadRequestException('A valid client request ID is required');
    }
    const requestId = body.client_request_id.toLowerCase();
    const hash = createHash('sha256').update(JSON.stringify({ name, ...input })).digest('hex');
    const existing = async () => {
      const plan = await this.db.getRepository(GeoRoutePlan)
        .createQueryBuilder('p')
        .addSelect('p.request_hash')
        .where('p.organization_id = :org AND p.client_request_id = :requestId', { org, requestId })
        .getOne();
      if (plan && plan.request_hash !== hash) throw new ConflictException('Request ID already used for another route');
      if (plan) delete (plan as any).request_hash;
      return plan;
    };
    const prior = await existing();
    if (prior) return prior;
    try {
      return await this.db.transaction(async (manager) => {
        const snapshot = await this.calculate(manager, org, input);
        const repo = manager.getRepository(GeoRoutePlan);
        const plan = await repo.save(repo.create({ organization_id: org, client_request_id: requestId,
          request_hash: hash, name, snapshot, status: 'active', version: 1, created_by: actor, updated_by: actor }));
        await manager.getRepository(GeoRoutePlanEvent).save({ plan_id: plan.id, actor_id: actor, kind: 'created', plan_version: 1 });
        delete (plan as any).request_hash;
        return plan;
      });
    } catch (error: any) {
      if (isUniqueViolation(error)) {
        const prior = await existing();
        if (prior) return prior;
      }
      throw error;
    }
  }

  async change(org: string, actor: string, id: string, body: any, archive: boolean) {
    this.workspace(org);
    if (!body || !Number.isSafeInteger(body.version) || body.version < 1) throw new BadRequestException('A valid version is required');
    const input = archive ? null : this.input(body);
    const name = archive ? null : this.name(body.name);
    return this.db.transaction(async (manager) => {
      const repo = manager.getRepository(GeoRoutePlan);
      const plan = await repo.findOneBy({ id, organization_id: org });
      if (!plan) throw new NotFoundException('Route plan not found');
      if (plan.status !== 'active' || plan.version !== body.version) throw new ConflictException('Route changed. Reload before saving.');
      const snapshot = input ? await this.calculate(manager, org, input) : plan.snapshot;
      const result = await repo.update({ id, organization_id: org, version: body.version, status: 'active' }, {
        name: name ?? plan.name, snapshot, status: archive ? 'archived' : 'active',
        version: body.version + 1, updated_by: actor, updated_at: new Date(),
      });
      if (result.affected !== 1) throw new ConflictException('Route changed. Reload before saving.');
      await manager.getRepository(GeoRoutePlanEvent).save({ plan_id: id, actor_id: actor,
        kind: archive ? 'archived' : 'updated', plan_version: body.version + 1 });
      return (await repo.findOneBy({ id, organization_id: org }))!;
    });
  }
}
