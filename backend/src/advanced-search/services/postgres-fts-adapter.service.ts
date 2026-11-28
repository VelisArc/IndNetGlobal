import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { SearchAdapterRequest, SearchEngineAdapter, SearchResult } from '../interfaces/search-engine-adapter.interface';
import { SearchIndex } from '../entities/search-index.entity';

@Injectable()
export class PostgresFtsAdapterService implements SearchEngineAdapter, OnModuleInit {
  private readonly logger = new Logger(PostgresFtsAdapterService.name);

  constructor(private readonly dataSource: DataSource) {}

  async onModuleInit(): Promise<void> {
    this.logger.log('PostgreSQL FTS adapter initialized');
  }

  async search(index: SearchIndex, request: SearchAdapterRequest): Promise<SearchResult> {
    const startTime = Date.now();

    try {
      const tableName = this.getTableName(index);
      const { query, params } = this.buildPostgresQuery(tableName, request);

      const result = await this.dataSource.query(query, params);
      const countResult = await this.dataSource.query(this.buildCountQuery(tableName, request), params.slice(0, -2));

      const hits = result || [];
      const totalHits = parseInt(countResult[0]?.total || '0', 10);

      const facets = await this.extractFacets(tableName, request);
      const suggestions = await this.generateSuggestions(tableName, request.q);
      const corrections = await this.extractCorrections(tableName, request.q);
      const highlights = this.extractHighlights(hits, request);

      return {
        hits: hits.map(hit => ({
          id: hit.id,
          score: hit.rank || 1,
          ...hit,
          highlights: hit.highlights,
        })),
        totalHits,
        tookMs: Date.now() - startTime,
        facets,
        suggestions,
        corrections,
        highlights,
      };
    } catch (error) {
      this.logger.error(`PostgreSQL FTS search failed: ${error.message}`);
      throw error;
    }
  }

  async indexDocuments(index: SearchIndex, documents: any[]): Promise<void> {
    if (documents.length === 0) return;

    const tableName = this.getTableName(index);
    const columns = this.getColumns(documents[0]);
    const placeholders = documents.map((_, i) => {
      const offset = i * columns.length;
      return `(${columns.map((_, j) => `$${offset + j + 1}`).join(', ')})`;
    }).join(', ');

    const flatValues = documents.flatMap(doc => columns.map(col => doc[col]));

    const query = `
      INSERT INTO ${tableName} (${columns.join(', ')})
      VALUES ${placeholders}
      ON CONFLICT (id) DO UPDATE SET
        ${columns.filter(c => c !== 'id').map(c => `${c} = EXCLUDED.${c}`).join(', ')},
        search_vector =
          setweight(to_tsvector('english', COALESCE(EXCLUDED.name, '')), 'A') ||
          setweight(to_tsvector('english', COALESCE(EXCLUDED.description, '')), 'B') ||
          setweight(to_tsvector('english', COALESCE(EXCLUDED.content, '')), 'C') ||
          setweight(to_tsvector('english', COALESCE(EXCLUDED.tags::text, '')), 'D'),
        updated_at = NOW()
    `;

    try {
      await this.dataSource.query(query, flatValues);
    } catch (error) {
      this.logger.error(`PostgreSQL FTS index documents failed: ${error.message}`);
      throw error;
    }
  }

  async deleteDocuments(index: SearchIndex, documentIds: string[]): Promise<void> {
    if (documentIds.length === 0) return;

    const tableName = this.getTableName(index);
    const placeholders = documentIds.map((_, i) => `$${i + 1}`).join(', ');

    try {
      await this.dataSource.query(
        `DELETE FROM ${tableName} WHERE id IN (${placeholders})`,
        documentIds
      );
    } catch (error) {
      this.logger.error(`PostgreSQL FTS delete documents failed: ${error.message}`);
      throw error;
    }
  }

  async updateSettings(index: SearchIndex, settings: any): Promise<void> {
    const tableName = this.getTableName(index);

    try {
      // Create table if not exists
      await this.dataSource.query(`
        CREATE TABLE IF NOT EXISTS ${tableName} (
          id UUID PRIMARY KEY,
          name TEXT,
          description TEXT,
          content TEXT,
          tags TEXT[],
          category TEXT,
          metadata JSONB,
          search_vector TSVECTOR,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
        )
      `);

      // Create search vector trigger
      await this.dataSource.query(`
        CREATE OR REPLACE FUNCTION ${tableName}_search_vector_update()
        RETURNS TRIGGER AS $$
        BEGIN
          NEW.search_vector :=
            setweight(to_tsvector('english', COALESCE(NEW.name, '')), 'A') ||
            setweight(to_tsvector('english', COALESCE(NEW.description, '')), 'B') ||
            setweight(to_tsvector('english', COALESCE(NEW.content, '')), 'C') ||
            setweight(to_tsvector('english', COALESCE(NEW.tags::text, '')), 'D');
          NEW.updated_at := NOW();
          RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
      `);

      await this.dataSource.query(`
        DROP TRIGGER IF EXISTS ${tableName}_search_vector_trigger ON ${tableName};
        CREATE TRIGGER ${tableName}_search_vector_trigger
        BEFORE INSERT OR UPDATE ON ${tableName}
        FOR EACH ROW EXECUTE FUNCTION ${tableName}_search_vector_update();
      `);

      // Create GIN index for full-text search
      await this.dataSource.query(`
        CREATE INDEX IF NOT EXISTS ${tableName}_search_vector_idx
        ON ${tableName} USING GIN (search_vector);
      `);

      // Create indexes for common filter fields
      await this.dataSource.query(`
        CREATE INDEX IF NOT EXISTS ${tableName}_category_idx ON ${tableName} (category);
        CREATE INDEX IF NOT EXISTS ${tableName}_created_at_idx ON ${tableName} (created_at);
        CREATE INDEX IF NOT EXISTS ${tableName}_tags_idx ON ${tableName} USING GIN (tags);
      `);

    } catch (error) {
      this.logger.error(`PostgreSQL FTS update settings failed: ${error.message}`);
      throw error;
    }
  }

  async getStats(index: SearchIndex): Promise<any> {
    const tableName = this.getTableName(index);

    try {
      const countResult = await this.dataSource.query(`SELECT COUNT(*) as count FROM ${tableName}`);
      const sizeResult = await this.dataSource.query(`
        SELECT pg_total_relation_size('${tableName}') as size
      `);

      return {
        documentCount: parseInt(countResult[0]?.count || '0', 10),
        sizeInBytes: parseInt(sizeResult[0]?.size || '0', 10),
      };
    } catch (error) {
      this.logger.error(`PostgreSQL FTS get stats failed: ${error.message}`);
      return {};
    }
  }

  async healthCheck(index: SearchIndex): Promise<boolean> {
    try {
      await this.dataSource.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  private getTableName(index: SearchIndex): string {
    return `search_index_${index.organizationId}_${index.name}`.toLowerCase().replace(/[^a-z0-9_]/g, '_');
  }

  private getColumns(doc: any): string[] {
    return Object.keys(doc).filter(key => key !== 'highlights' && key !== '_formatted');
  }

  private buildPostgresQuery(tableName: string, request: SearchAdapterRequest): { query: string; params: any[] } {
    const params: any[] = [];
    let paramIndex = 1;

    const selectFields = request.attributesToRetrieve?.join(', ') || '*';
    const tsQuery = request.q ? this.buildTsQuery(request.q, params, paramIndex) : null;
    if (tsQuery) paramIndex = tsQuery.nextParamIndex;

    let whereClause = 'WHERE 1=1';
    if (tsQuery) {
      whereClause += ` AND search_vector @@ ${tsQuery.query}`;
    }

    if (request.filters) {
      for (const [field, value] of Object.entries(request.filters)) {
        if (Array.isArray(value)) {
          whereClause += ` AND ${field} = ANY($${paramIndex})`;
          params.push(value);
          paramIndex++;
        } else if (typeof value === 'object' && value !== null) {
          for (const [op, val] of Object.entries(value)) {
            const pgOp = this.postgresRangeOp(op);
            whereClause += ` AND ${field} ${pgOp} $${paramIndex}`;
            params.push(val);
            paramIndex++;
          }
        } else {
          whereClause += ` AND ${field} = $${paramIndex}`;
          params.push(value);
          paramIndex++;
        }
      }
    }

    let orderBy = 'ORDER BY ';
    if (request.sort && request.sort.length > 0) {
      orderBy += request.sort.map(s => `${s.field} ${s.order || 'DESC'}`).join(', ');
    } else if (tsQuery) {
      orderBy += 'ts_rank_cd(search_vector, ' + tsQuery.query + ') DESC';
    } else {
      orderBy += 'created_at DESC';
    }

    const limit = request.limit || 20;
    const offset = ((request.page || 1) - 1) * limit;

    // Build highlights if requested
    let highlightSelect = '';
    if (request.highlight && tsQuery) {
      highlightSelect = `, ts_headline('english', COALESCE(content, ''), ${tsQuery.query}, 'StartSel=<mark>, StopSel=</mark>, MaxFragments=3, FragmentDelimiter=...') as highlights`;
    }

    const query = `
      SELECT ${selectFields}${highlightSelect},
        ${tsQuery ? `ts_rank_cd(search_vector, ${tsQuery.query}) as rank` : '1 as rank'}
      FROM ${tableName}
      ${whereClause}
      ${orderBy}
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;

    params.push(limit, offset);

    return { query, params };
  }

  private buildCountQuery(tableName: string, request: SearchAdapterRequest): string {
    const params: any[] = [];
    let paramIndex = 1;

    const tsQuery = request.q ? this.buildTsQuery(request.q, params, paramIndex) : null;
    if (tsQuery) paramIndex = tsQuery.nextParamIndex;

    let whereClause = 'WHERE 1=1';
    if (tsQuery) {
      whereClause += ` AND search_vector @@ ${tsQuery.query}`;
    }

    if (request.filters) {
      for (const [field, value] of Object.entries(request.filters)) {
        if (Array.isArray(value)) {
          whereClause += ` AND ${field} = ANY($${paramIndex})`;
          params.push(value);
          paramIndex++;
        } else if (typeof value === 'object' && value !== null) {
          for (const [op, val] of Object.entries(value)) {
            const pgOp = this.postgresRangeOp(op);
            whereClause += ` AND ${field} ${pgOp} $${paramIndex}`;
            params.push(val);
            paramIndex++;
          }
        } else {
          whereClause += ` AND ${field} = $${paramIndex}`;
          params.push(value);
          paramIndex++;
        }
      }
    }

    return `SELECT COUNT(*) as total FROM ${tableName} ${whereClause}`;
  }

  private buildTsQuery(query: string, params: any[], paramIndex: number): { query: string; nextParamIndex: number } {
    // Sanitize and build to_tsquery
    const sanitized = query
      .replace(/[&|!()]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .map(word => `${word}:*`)
      .join(' & ');

    params.push(sanitized);
    return { query: `to_tsquery('english', $${paramIndex})`, nextParamIndex: paramIndex + 1 };
  }

  private postgresRangeOp(op: string): string {
    switch (op) {
      case 'gte': return '>=';
      case 'lte': return '<=';
      case 'gt': return '>';
      case 'lt': return '<';
      default: return '=';
    }
  }

  private async extractFacets(tableName: string, request: SearchAdapterRequest): Promise<Record<string, any>> {
    if (!request.facets) return {};

    const facets: Record<string, any> = {};
    const params: any[] = [];
    let paramIndex = 1;

    const tsQuery = request.q ? this.buildTsQuery(request.q, params, paramIndex) : null;
    if (tsQuery) paramIndex = tsQuery.nextParamIndex;

    let whereClause = 'WHERE 1=1';
    if (tsQuery) {
      whereClause += ` AND search_vector @@ ${tsQuery.query}`;
    }

    if (request.filters) {
      for (const [field, value] of Object.entries(request.filters)) {
        if (Array.isArray(value)) {
          whereClause += ` AND ${field} = ANY($${paramIndex})`;
          params.push(value);
          paramIndex++;
        } else if (typeof value === 'object' && value !== null) {
          for (const [op, val] of Object.entries(value)) {
            const pgOp = this.postgresRangeOp(op);
            whereClause += ` AND ${field} ${pgOp} $${paramIndex}`;
            params.push(val);
            paramIndex++;
          }
        } else {
          whereClause += ` AND ${field} = $${paramIndex}`;
          params.push(value);
          paramIndex++;
        }
      }
    }

    for (const [field, config] of Object.entries(request.facets)) {
      try {
        const facetQuery = `
          SELECT ${field} as value, COUNT(*) as count
          FROM ${tableName}
          ${whereClause}
          AND ${field} IS NOT NULL
          GROUP BY ${field}
          ORDER BY count DESC
          LIMIT ${config.size || 20}
        `;
        const result = await this.dataSource.query(facetQuery, params);
        facets[field] = result.map(row => ({ value: row.value, count: parseInt(row.count, 10) }));
      } catch (error) {
        this.logger.warn(`Facet extraction failed for ${field}: ${error.message}`);
        facets[field] = [];
      }
    }

    return facets;
  }

  private async generateSuggestions(tableName: string, query: string): Promise<string[]> {
    if (!query || query.length < 2) return [];

    try {
      const result = await this.dataSource.query(`
        SELECT DISTINCT name
        FROM ${tableName}
        WHERE name ILIKE $1
        LIMIT 10
      `, [`${query}%`]);

      return result.map((row: any) => row.name).filter(Boolean);
    } catch {
      return [];
    }
  }

  private async extractCorrections(tableName: string, query: string): Promise<Record<string, string>> {
    // PostgreSQL FTS doesn't have built-in spell correction
    // Could integrate with pg_trgm for similarity
    return {};
  }

  private extractHighlights(hits: any[], request: SearchAdapterRequest): Record<string, any> {
    const highlights: Record<string, any> = {};
    for (const hit of hits) {
      if (hit.highlights) {
        highlights[hit.id] = { content: hit.highlights };
      }
    }
    return highlights;
  }
}
