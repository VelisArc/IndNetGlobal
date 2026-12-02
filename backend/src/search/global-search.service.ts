import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Brackets } from 'typeorm';
import { SearchSynonym, SearchHistory, SavedSearch } from './entities/search.entity';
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
    @InjectRepository(SavedSearch)
    private readonly savedSearchRepo: Repository<SavedSearch>,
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
  ): Promise<SearchResult[]> {
    const normalizedQuery = (query || '').trim();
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
      );
      results.push(...products);
    }
    if (searchTypes.includes('supplier')) {
      const suppliers = await this.searchSuppliers(
        orgId,
        searchTerms,
        safeLimit,
        normalizedQuery,
      );
      results.push(...suppliers);
    }
    // Anonymous public searches are not persisted in organisation-scoped
    // history (the column is non-nullable and has no tenant).
    if (orgId) {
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
    const words = query.split(/\s+/).filter(Boolean);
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
            parameters[key] = `%${term}%`;
            where.orWhere(
              `(p.name LIKE :${key} OR p.description LIKE :${key} OR p.sku LIKE :${key} OR p.tags LIKE :${key})`,
            );
          });
        }),
      );
      qb.setParameters(parameters);
      const products = await qb.take(limit).getMany();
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
        },
      }));
    } catch (err) {
      this.logger.error(`Product search error: ${err.message}`);
      return [];
    }
  }

  private async searchSuppliers(
    orgId: string | null,
    searchTerms: string[],
    limit: number,
    originalQuery: string,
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
            parameters[key] = `%${term}%`;
            where.orWhere(
              `(s.company_name LIKE :${key} OR s.main_products LIKE :${key} OR s.region LIKE :${key})`,
            );
          });
        }),
      );
      supplierQuery.setParameters(parameters);
      const suppliers = await supplierQuery.take(limit).getMany();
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
          region: s.region,
          rating: s.rating,
          verified: s.is_verified,
        },
      }));
    } catch (err) {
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
    const trimmed = typeof prefix === 'string' ? prefix.trim() : '';
    if (trimmed.length < 2) return [];
    const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 25);
    const productQuery = this.productRepo
      .createQueryBuilder('p')
      .select('DISTINCT p.name', 'name')
      .where('p.name LIKE :prefix', { prefix: `${trimmed}%` });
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
    const products = await productQuery.limit(safeLimit).getRawMany();
    const suggestions = products.map((p: any) => p.name);
    const synonymQuery = this.synonymRepo.createQueryBuilder('s').where(
      new Brackets((where) => {
        where.where('s.term LIKE :prefix').orWhere('s.synonyms LIKE :prefix');
      }),
      { prefix: `${trimmed}%` },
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
    if (!term?.trim()) {
      throw new BadRequestException('Synonym term is required');
    }
    if (!Array.isArray(synonyms) || synonyms.length === 0) {
      throw new BadRequestException('At least one synonym is required');
    }
    if (scope === 'org' && !orgId) {
      throw new BadRequestException(
        'Organisation scope requires an authenticated organisation',
      );
    }
    const existing = await this.synonymRepo.findOne({
      where:
        scope === 'org'
          ? { term, scope, organization_id: orgId }
          : { term, scope },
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
      organization_id: orgId,
    });
    return this.synonymRepo.save(syn);
  }

  async getSynonyms(term: string, orgId?: string | null): Promise<string[]> {
    const normalizedTerm = typeof term === 'string' ? term.trim() : '';
    if (!normalizedTerm) return [];
    const allRows = await this.synonymRepo.find();
    // Global/industry synonyms are shared. Organisation-scoped synonyms must
    // never leak into another tenant's query expansion.
    const visible = allRows.filter(
      (s) => s.scope !== 'org' || (!!orgId && s.organization_id === orgId),
    );
    const matching = visible.filter(
      (s) =>
        s.term === normalizedTerm ||
        (Array.isArray(s.synonyms) && s.synonyms.includes(normalizedTerm)),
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
    return this.historyRepo.find({
      where: { organization_id: orgId, user_id: userId },
      order: { created_at: 'DESC' },
      take: limit,
    });
  }

  async getSavedSearches(orgId: string, userId: string): Promise<SavedSearch[]> {
    return this.savedSearchRepo.find({
      where: { organization_id: orgId, user_id: userId },
      order: { created_at: 'DESC' },
    });
  }

  async saveSearch(
    orgId: string,
    userId: string,
    name: string,
    query: Record<string, any>,
  ): Promise<SavedSearch> {
    if (!name || !name.trim()) {
      throw new BadRequestException('name is required');
    }
    const entity = this.savedSearchRepo.create({
      organization_id: orgId,
      user_id: userId,
      name: name.trim().slice(0, 200),
      query: query || {},
    });
    return this.savedSearchRepo.save(entity);
  }

  async deleteSavedSearch(
    orgId: string,
    userId: string,
    id?: string,
  ): Promise<{ deleted: boolean }> {
    if (id) {
      await this.savedSearchRepo.delete({ id, organization_id: orgId, user_id: userId });
    } else {
      await this.savedSearchRepo.delete({ organization_id: orgId, user_id: userId });
    }
    return { deleted: true };
  }
}
