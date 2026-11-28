import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { GeoBoundaryEntity } from '../entities/geo-boundary.entity';

export interface GeoJsonFeature {
  type: 'Feature';
  id?: string | number;
  geometry: Record<string, any> | null;
  properties: Record<string, any>;
}

export interface GeoJsonFeatureCollection {
  type: 'FeatureCollection';
  features: GeoJsonFeature[];
}

@Injectable()
export class MapService {
  constructor(
    @InjectRepository(GeoBoundaryEntity) private readonly boundaryRepository: Repository<GeoBoundaryEntity>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async getTile(z: number, x: number, y: number, layers?: string[]): Promise<Buffer> {
    if (!Number.isInteger(z) || z < 0 || z > 22) throw new BadRequestException('zoom must be an integer from 0 to 22');
    const tileCount = 2 ** z;
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= tileCount || y >= tileCount) {
      throw new BadRequestException('x and y must identify a valid tile at the requested zoom');
    }
    if (this.dataSource.options.type !== 'postgres') {
      throw new ServiceUnavailableException('Vector tiles require PostgreSQL with PostGIS enabled');
    }

    const layerFilter = layers?.filter(Boolean) || [];
    const rows = await this.dataSource.query(
      `SELECT ST_AsMVT(tile_features, 'geo_boundaries', 4096, 'geom') AS tile
       FROM (
         SELECT b.id, b.name, b.properties,
           ST_AsMVTGeom(
             ST_Transform(
               ST_SetSRID(ST_GeomFromGeoJSON(
                 CASE WHEN (b.geometry::jsonb ? 'geometry')
                   THEN (b.geometry::jsonb -> 'geometry')::text
                   ELSE b.geometry END
               ), 4326),
               3857
             ),
             ST_TileEnvelope($1, $2, $3), 4096, 64, true
           ) AS geom
         FROM geo_boundaries b
         WHERE b.is_valid = TRUE
           AND (cardinality($4::text[]) = 0 OR b.boundary_type = ANY($4::text[]))
       ) AS tile_features
       WHERE geom IS NOT NULL`,
      [z, x, y, layerFilter],
    );
    const tile = rows?.[0]?.tile;
    if (!tile) return Buffer.alloc(0);
    if (Buffer.isBuffer(tile)) return tile;
    return Buffer.from(String(tile).replace(/^\\x/, ''), 'hex');
  }

  async getFeatures(bbox: number[], layers?: string[], _zoom = 14): Promise<GeoJsonFeatureCollection> {
    if (bbox.length !== 4 || bbox.some(value => !Number.isFinite(value))) {
      throw new BadRequestException('bbox must contain minLng,minLat,maxLng,maxLat numbers');
    }
    const [minLng, minLat, maxLng, maxLat] = bbox;
    if (minLng < -180 || maxLng > 180 || minLat < -90 || maxLat > 90 || minLng > maxLng || minLat > maxLat) {
      throw new BadRequestException('bbox coordinates are outside valid geographic bounds');
    }

    const query = this.boundaryRepository.createQueryBuilder('boundary')
      .where('boundary.is_valid = :valid', { valid: true })
      .orderBy('boundary.updated_at', 'DESC')
      .take(5000);
    if (layers?.length) query.andWhere('boundary.boundary_type IN (:...layers)', { layers });

    const features: GeoJsonFeature[] = [];
    for (const boundary of await query.getMany()) {
      let parsed: any;
      try {
        parsed = JSON.parse(boundary.geometry);
      } catch {
        continue;
      }
      const geometry = parsed?.type === 'Feature' ? parsed.geometry : parsed?.type === 'FeatureCollection' ? null : parsed;
      if (!geometry?.type || !Array.isArray(geometry.coordinates)) continue;
      const bounds = this.getCoordinateBounds(geometry.coordinates);
      if (!bounds || bounds[2] < minLng || bounds[0] > maxLng || bounds[3] < minLat || bounds[1] > maxLat) continue;
      features.push({
        type: 'Feature',
        id: boundary.id,
        geometry,
        properties: { ...boundary.properties, name: boundary.name, boundary_type: boundary.boundary_type },
      });
    }
    return { type: 'FeatureCollection', features };
  }

  private getCoordinateBounds(coordinates: any): [number, number, number, number] | null {
    const values: Array<[number, number]> = [];
    const visit = (value: any): void => {
      if (!Array.isArray(value)) return;
      if (value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') {
        values.push([value[0], value[1]]);
        return;
      }
      for (const child of value) visit(child);
    };
    visit(coordinates);
    if (!values.length) return null;
    return [
      Math.min(...values.map(point => point[0])),
      Math.min(...values.map(point => point[1])),
      Math.max(...values.map(point => point[0])),
      Math.max(...values.map(point => point[1])),
    ];
  }
}
