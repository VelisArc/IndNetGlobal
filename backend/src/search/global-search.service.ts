import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Brackets, IsNull } from 'typeorm';
import { SearchSynonym, SearchHistory } from './entities/search.entity';
import { Product } from '../catalog/entities/product.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';

export interface SearchResult {
  type: 'product' | 'supplier' | 'rfq' | 'inquiry';
  id: string;
  title: string;
  description?: string;
  score: number;
  metadata?: Record<string, any>;
}

// LIKE patterns are supplied as parameters, with ! as the explicit escape.
// Treat user-entered percent and underscore characters as literal text.
export function escapeSearchLike(value: string): string {
  return value.replace(/[!%_]/g, '!$&');
}

@Injectable()
export class GlobalSearchService {
  private readonly logger = new Logger(GlobalSearchService.name);
  /**
   * The identity gate treats a half-saved Business Identity as a personal
   * account. Marketplace results must follow it so discovery never surfaces a
   * listing that checkout would refuse.
   */
  private static readonly EXCLUDE_INCOMPLETE_SELLERS = `NOT EXISTS (
    SELECT 1 FROM company_profiles biz_profile
    WHERE biz_profile.org_id = p.organization_id
      AND (
        COALESCE(TRIM(biz_profile.company_name), '') = ''
        OR COALESCE(TRIM(biz_profile.email), '') = ''
        OR COALESCE(TRIM(biz_profile.phone), '') = ''
        OR COALESCE(TRIM(biz_profile.company_type), '') = ''
        OR COALESCE(TRIM(biz_profile.establishment_nature), '') = ''
        OR biz_profile.founded_year IS NULL
        OR COALESCE(TRIM(biz_profile.employee_count_range), '') = ''
        OR COALESCE(TRIM(biz_profile.revenue_range), '') = ''
        OR COALESCE(TRIM(biz_profile.logo_url), '') = ''
        OR biz_profile.latitude IS NULL
        OR biz_profile.longitude IS NULL
        OR COALESCE(TRIM(biz_profile.description), '') = ''
      )
  )`;
  private readonly stopwords = new Set([
    'the',
    'a',
    'an',
    'and',
    'or',
    'but',
    'is',
    'are',
    'was',
    'were',
    'in',
    'on',
    'at',
    'to',
    'for',
    'of',
    'with',
    'by',
  ]);

  constructor(
    @InjectRepository(SearchSynonym)
    private readonly synonymRepo: Repository<SearchSynonym>,
    @InjectRepository(SearchHistory)
    private readonly historyRepo: Repository<SearchHistory>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(SupplierProfile)
    private readonly supplierRepo: Repository<SupplierProfile>,
  ) {}

  // ============================================================
  // Global Search
  // ============================================================

  async globalSearch(
    orgId: string | null,
    query: string,
    types?: ('product' | 'supplier')[],
    limit: number = 20,
    userId?: string,
    options?: { recordHistory?: boolean; strict?: boolean },
  ): Promise<SearchResult[]> {
    const normalizedQuery = typeof query === 'string' ? query.trim().slice(0, 500) : '';
    if (!normalizedQuery) return [];

    const safeLimit = Math.min(
      100,
      Math.max(
        1,
        Number.isFinite(Number(limit)) ? Math.floor(Number(limit)) : 20,
      ),
    );
    const searchTerms = await this.expandTerms(normalizedQuery, orgId);
    const searchTypes = types || ['product', 'supplier'];
    const results: SearchResult[] = [];

    if (searchTypes.includes('product')) {
      const products = await this.searchProducts(
        orgId,
        searchTerms,
        safeLimit,
        normalizedQuery,
        options?.strict,
      );
      results.push(...products);
    }
    if (searchTypes.includes('supplier')) {
      const suppliers = await this.searchSuppliers(
        orgId,
        searchTerms,
        safeLimit,
        normalizedQuery,
        options?.strict,
      );
      results.push(...suppliers);
    }
    // Anonymous public searches are not persisted in organisation-scoped
    // history (the column is non-nullable and has no tenant).
    if (orgId && options?.recordHistory !== false) {
      await this.recordSearch(orgId, normalizedQuery, results.length, userId);
    }
    return results.sort((a, b) => b.score - a.score).slice(0, safeLimit);
  }

  /**
   * Build the list of LIKE terms for a query. Synonym expansion must stay a
   * list of terms: joining them into `term ("a" OR "b")` and interpolating
   * the result into `%…%` made every synonym-backed search return nothing.
   */
  private async expandTerms(
    query: string,
    orgId?: string | null,
  ): Promise<string[]> {
    const terms = new Set<string>([query]);
    const words = query.split(/\s+/).filter(Boolean).slice(0, 12);
    for (const word of words) {
      const synonyms = await this.getSynonyms(word, orgId);
      for (const synonym of synonyms) {
        const trimmed = synonym.trim();
        if (trimmed.length >= 2) terms.add(trimmed);
      }
    }
    return Array.from(terms).slice(0, 12);
  }

  private async searchProducts(
    orgId: string | null,
    searchTerms: string[],
    limit: number,
    originalQuery: string,
    strict = false,
  ): Promise<SearchResult[]> {
    try {
      const qb = this.productRepo.createQueryBuilder('p');
      if (orgId) {
        // Authenticated users search their own catalogue *and* the public
        // marketplace; previously only their own products were returned.
        qb.andWhere(
          '(p.organization_id = :orgId OR (p.status = :status AND p.is_active = :active AND p.visibility = :visibility))',
          {
            orgId,
            status: 'active',
            active: true,
            visibility: 'public',
          },
        );
      } else {
        // Public catalogue: never surface drafts, inactive or private items.
        qb.andWhere('p.status = :status', { status: 'active' })
          .andWhere('p.is_active = :active', { active: true })
          .andWhere('p.visibility = :visibility', { visibility: 'public' });
      }
      qb.andWhere(
        orgId
          ? `(p.organization_id = :orgId OR ${GlobalSearchService.EXCLUDE_INCOMPLETE_SELLERS})`
          : GlobalSearchService.EXCLUDE_INCOMPLETE_SELLERS,
        orgId ? { orgId } : undefined,
      );
      const parameters: Record<string, string> = {};
      qb.andWhere(
        new Brackets((where) => {
          searchTerms.forEach((term, index) => {
            const key = `productTerm${index}`;
            parameters[key] = `%${escapeSearchLike(term.toLowerCase())}%`;
            where.orWhere(
              `(LOWER(p.name) LIKE :${key} ESCAPE '!' OR LOWER(p.description) LIKE :${key} ESCAPE '!' OR LOWER(p.sku) LIKE :${key} ESCAPE '!' OR LOWER(p.tags) LIKE :${key} ESCAPE '!')`,
            );
          });
        }),
      );
      qb.setParameters(parameters);
      // Rank the candidate set before applying the limit. Sorting only the
      // returned rows can exclude exact matches in larger catalogues.
      const exact = originalQuery.toLowerCase();
      const prefix = `${escapeSearchLike(exact)}%`;
      const products = await qb
        .orderBy(`CASE WHEN LOWER(p.sku) = :rankExact OR LOWER(p.name) = :rankExact THEN 0
          WHEN LOWER(p.name) LIKE :rankPrefix ESCAPE '!' OR LOWER(p.sku) LIKE :rankPrefix ESCAPE '!' THEN 1
          WHEN LOWER(p.name) LIKE :rankContains ESCAPE '!' THEN 2 ELSE 3 END`, 'ASC')
        .addOrderBy('p.name', 'ASC').addOrderBy('p.id', 'ASC')
        .setParameters({ rankExact: exact, rankPrefix: prefix, rankContains: `%${escapeSearchLike(exact)}%` })
        .take(limit).getMany();
      return products.map((p) => ({
        type: 'product' as const,
        id: p.id,
        title: p.name,
        description: p.description || '',
        score: this.computeScore(
          originalQuery,
          [p.name, p.sku, (p.tags || []).join(' '), p.description || '']
            .filter(Boolean)
            .join(' '),
        ),
        metadata: {
          sku: p.sku,
          tags: p.tags,
          price: (p as any).base_price,
          currency: (p as any).currency,
          publicly_visible: p.status === 'active' && p.is_active && p.visibility === 'public',
        },
      }));
    } catch (err) {
      if (strict) throw err;
      this.logger.error(`Product search error: ${err.message}`);
      return [];
    }
  }

  private async searchSuppliers(
    orgId: string | null,
    searchTerms: string[],
    limit: number,
    originalQuery: string,
    strict = false,
  ): Promise<SearchResult[]> {
    try {
      const supplierQuery = this.supplierRepo
        .createQueryBuilder('s')
        .where(
          orgId
            ? '(s.org_id = :orgId OR s.verification_status = :verified)'
            : 's.verification_status = :verified',
          orgId ? { orgId, verified: 'verified' } : { verified: 'verified' },
        )
        .andWhere(
          '(s.is_blacklisted = :notBlacklisted OR s.is_blacklisted IS NULL)',
          {
            notBlacklisted: false,
          },
        );
      const parameters: Record<string, string> = {};
      supplierQuery.andWhere(
        new Brackets((where) => {
          searchTerms.forEach((term, index) => {
            const key = `supplierTerm${index}`;
            parameters[key] = `%${escapeSearchLike(term.toLowerCase())}%`;
            where.orWhere(
              `(LOWER(s.company_name) LIKE :${key} ESCAPE '!' OR LOWER(s.main_products) LIKE :${key} ESCAPE '!' OR LOWER(s.region) LIKE :${key} ESCAPE '!')`,
            );
          });
        }),
      );
      supplierQuery.setParameters(parameters);
      const exact = originalQuery.toLowerCase();
      const suppliers = await supplierQuery
        .orderBy(`CASE WHEN LOWER(s.company_name) = :rankExact THEN 0
          WHEN LOWER(s.company_name) LIKE :rankPrefix ESCAPE '!' THEN 1 ELSE 2 END`, 'ASC')
        .addOrderBy('s.company_name', 'ASC').addOrderBy('s.id', 'ASC')
        .setParameters({ rankExact: exact, rankPrefix: `${escapeSearchLike(exact)}%` })
        .take(limit).getMany();
      return suppliers.map((s) => ({
        type: 'supplier' as const,
        id: s.id,
        title: s.company_name || '',
        description: Array.isArray(s.main_products)
          ? s.main_products.join(', ')
          : s.main_products || '',
        score: this.computeScore(
          originalQuery,
          [
            s.company_name || '',
            Array.isArray(s.main_products)
              ? s.main_products.join(' ')
              : s.main_products || '',
            s.region || '',
          ]
            .filter(Boolean)
            .join(' '),
        ),
        metadata: {
          organization_id: s.org_id,
          region: s.region,
          rating: s.rating,
          verified: s.is_verified,
          publicly_visible: s.verification_status === 'verified',
        },
      }));
    } catch (err) {
      if (strict) throw err;
      this.logger.error(`Supplier search error: ${err.message}`);
      return [];
    }
  }

  private computeScore(query: string, text: string): number {
    const lowerQuery = query.toLowerCase();
    const lowerText = text.toLowerCase();
    if (lowerText === lowerQuery) return 100;
    if (lowerText.startsWith(lowerQuery)) return 80;
    if (lowerText.includes(lowerQuery)) return 60;
    const queryWords = lowerQuery
      .split(/\s+/)
      .filter((w) => !this.stopwords.has(w));
    const matchedWords = queryWords.filter((w) => lowerText.includes(w));
    return queryWords.length > 0
      ? (matchedWords.length / queryWords.length) * 40
      : 20;
  }

  // ============================================================
  // Autocomplete
  // ============================================================

  async autocomplete(
    orgId: string | null,
    prefix: string,
    limit: number = 10,
  ): Promise<string[]> {
    const trimmed = typeof prefix === 'string' ? prefix.trim().slice(0, 200) : '';
    if (trimmed.length < 2) return [];
    const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 25);
    const productQuery = this.productRepo
      .createQueryBuilder('p')
      .select('DISTINCT p.name', 'name')
      .where("LOWER(p.name) LIKE :prefix ESCAPE '!'", {
        prefix: `${escapeSearchLike(trimmed.toLowerCase())}%`,
      });
    if (orgId) {
      productQuery.andWhere('p.organization_id = :orgId', { orgId });
    } else {
      // Anonymous autocomplete must only expose the public catalogue.
      productQuery
        .andWhere('p.status = :status', { status: 'active' })
        .andWhere('p.is_active = :active', { active: true })
        .andWhere('p.visibility = :visibility', { visibility: 'public' });
    }
    productQuery.andWhere(
      orgId
        ? `(p.organization_id = :orgId OR ${GlobalSearchService.EXCLUDE_INCOMPLETE_SELLERS})`
        : GlobalSearchService.EXCLUDE_INCOMPLETE_SELLERS,
      orgId ? { orgId } : undefined,
    );
    const products = await productQuery.orderBy('name', 'ASC').limit(safeLimit).getRawMany();
    const suggestions = products.map((p: any) => p.name);
    const synonymQuery = this.synonymRepo.createQueryBuilder('s').where(
      new Brackets((where) => {
        where.where("LOWER(s.term) LIKE :prefix ESCAPE '!'");
      }),
      { prefix: `${escapeSearchLike(trimmed.toLowerCase())}%` },
    );
    if (!orgId) {
      synonymQuery.andWhere('s.scope != :orgScope', { orgScope: 'org' });
    } else {
      synonymQuery.andWhere(
        '(s.scope != :orgScope OR s.organization_id = :orgId)',
        { orgScope: 'org', orgId },
      );
    }
    const synonymSuggestions = await synonymQuery.limit(5).getMany();
    for (const syn of synonymSuggestions) {
      if (
        syn.term.toLowerCase().startsWith(trimmed.toLowerCase()) &&
        !suggestions.includes(syn.term)
      ) {
        suggestions.push(syn.term);
      }
    }
    return suggestions.slice(0, safeLimit);
  }

  // ============================================================
  // Synonyms
  // ============================================================

  async addSynonym(
    term: string,
    synonyms: string[],
    scope: 'global' | 'industry' | 'org' = 'org',
    industry?: string,
    orgId?: string,
  ): Promise<SearchSynonym> {
    if (typeof term !== 'string' || !term.trim() || term.trim().length > 200) {
      throw new BadRequestException('Synonym term is required');
    }
    if (!['global', 'industry', 'org'].includes(scope)) {
      throw new BadRequestException('Invalid synonym scope');
    }
    if (!Array.isArray(synonyms) || synonyms.length === 0 || synonyms.length > 50 ||
        synonyms.some((s) => typeof s !== 'string' || !s.trim() || s.trim().length > 200)) {
      throw new BadRequestException('At least one synonym is required');
    }
    term = term.trim().toLowerCase();
    synonyms = Array.from(new Set(synonyms.map((s) => s.trim().toLowerCase())));
    if (scope === 'org' && !orgId) {
      throw new BadRequestException(
        'Organisation scope requires an authenticated organisation',
      );
    }
    const existing = await this.synonymRepo.findOne({
      where:
        scope === 'org'
          ? { term, scope, organization_id: orgId }
          : { term, scope, industry: industry || IsNull() },
    });
    if (existing) {
      const existingSynonyms = existing.synonyms || [];
      existing.synonyms = Array.from(
        new Set([...existingSynonyms, ...synonyms]),
      );
      return this.synonymRepo.save(existing);
    }
    const syn = this.synonymRepo.create({
      term,
      synonyms,
      scope,
      industry,
      organization_id: scope === 'org' ? orgId : null,
    });
    return this.synonymRepo.save(syn);
  }

  async getSynonyms(term: string, orgId?: string | null): Promise<string[]> {
    const normalizedTerm = typeof term === 'string' ? term.trim().toLowerCase() : '';
    if (!normalizedTerm) return [];
    // Narrow the database candidates before checking exact array members.
    // JSON is stored as text on both supported database drivers.
    const rows = this.synonymRepo.createQueryBuilder('s')
      .where("(LOWER(s.term) = :term OR LOWER(s.synonyms) LIKE :candidate ESCAPE '!')", {
        term: normalizedTerm, candidate: `%${escapeSearchLike(normalizedTerm)}%`,
      });
    if (orgId) {
      rows.andWhere("(s.scope IN ('global', 'industry') OR (s.scope = 'org' AND s.organization_id = :org))", { org: orgId });
    } else {
      rows.andWhere("s.scope IN ('global', 'industry')");
    }
    const allRows = await rows.getMany();
    // Global/industry synonyms are shared. Organisation-scoped synonyms must
    // never leak into another tenant's query expansion.
    const visible = allRows.filter(
      (s) => s.scope !== 'org' || (!!orgId && s.organization_id === orgId),
    );
    const matching = visible.filter(
      (s) =>
        s.term.toLowerCase() === normalizedTerm ||
        (Array.isArray(s.synonyms) && s.synonyms.some((s) => s.toLowerCase() === normalizedTerm)),
    );
    const result = new Set<string>([normalizedTerm]);
    for (const s of matching) {
      result.add(s.term);
      for (const syn of s.synonyms || []) result.add(syn);
    }
    return Array.from(result);
  }

  async expandQuery(query: string, orgId?: string | null): Promise<string[]> {
    return this.expandTerms(query, orgId);
  }

  // ============================================================
  // Search History & Analytics
  // ============================================================

  async recordSearch(
    orgId: string | null,
    query: string,
    resultCount: number,
    userId?: string,
  ): Promise<void> {
    const normalizedQuery = (query || '').trim().toLowerCase();
    // Public/anonymous searches are not attributed to an organisation and must
    // not be written to the tenant analytics table (organisation_id is NOT
    // NULL there). Never let search analytics break the actual search.
    if (!normalizedQuery || !orgId) return;

    try {
      const history = this.historyRepo.create({
        organization_id: orgId,
        user_id: userId,
        query: normalizedQuery,
        result_count: resultCount,
      });
      await this.historyRepo.save(history);
    } catch (err) {
      this.logger.warn(
        `Search history write failed: ${(err as Error).message}`,
      );
    }
  }

  async getPopularSearches(
    orgId: string,
    limit: number = 20,
  ): Promise<{ query: string; count: number }[]> {
    const history = await this.historyRepo
      .createQueryBuilder('h')
      .select('h.query', 'query')
      .addSelect('COUNT(*)', 'count')
      .where('h.organization_id = :orgId', { orgId })
      .groupBy('h.query')
      .orderBy('count', 'DESC')
      .limit(limit)
      .getRawMany();
    return history.map((h: any) => ({
      query: h.query,
      count: parseInt(h.count, 10),
    }));
  }

  async getZeroResultQueries(
    orgId: string,
    limit: number = 20,
  ): Promise<{ query: string; count: number }[]> {
    const history = await this.historyRepo
      .createQueryBuilder('h')
      .select('h.query', 'query')
      .addSelect('COUNT(*)', 'count')
      .where('h.organization_id = :orgId', { orgId })
      .andWhere('h.result_count = 0')
      .groupBy('h.query')
      .orderBy('count', 'DESC')
      .limit(limit)
      .getRawMany();
    return history.map((h: any) => ({
      query: h.query,
      count: parseInt(h.count, 10),
    }));
  }

  async getRecentSearches(
    orgId: string,
    userId: string,
    limit: number = 10,
  ): Promise<SearchHistory[]> {
    if (!orgId || !userId) throw new BadRequestException('Workspace and user are required');
    return this.historyRepo.find({
      where: { organization_id: orgId, user_id: userId },
      order: { created_at: 'DESC' },
      take: limit,
    });
  }
}
