import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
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

@Injectable()
export class GlobalSearchService {
  private readonly logger = new Logger(GlobalSearchService.name);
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
    orgId: string,
    query: string,
    types?: ('product' | 'supplier')[],
    limit: number = 20,
  ): Promise<SearchResult[]> {
    const normalizedQuery = (query || '').trim();
    if (!normalizedQuery) return [];

    const expandedQuery = await this.expandQuery(normalizedQuery);
    const searchTypes = types || ['product', 'supplier'];
    const results: SearchResult[] = [];

    if (searchTypes.includes('product')) {
      const products = await this.searchProducts(orgId, expandedQuery, limit);
      results.push(...products);
    }
    if (searchTypes.includes('supplier')) {
      const suppliers = await this.searchSuppliers(orgId, expandedQuery, limit);
      results.push(...suppliers);
    }
    await this.recordSearch(orgId, normalizedQuery, results.length);
    return results.sort((a, b) => b.score - a.score).slice(0, limit);
  }

  private async searchProducts(
    orgId: string,
    query: string,
    limit: number,
  ): Promise<SearchResult[]> {
    try {
      const qb = this.productRepo.createQueryBuilder('p');
      if (orgId) {
        qb.andWhere('p.organization_id = :orgId', { orgId });
      }
      // TODO: Replace LIKE-based search with full-text search (tsvector/tsquery or Elasticsearch)
      const products = await qb
        .andWhere(
          '(p.name LIKE :q OR p.description LIKE :q OR p.sku LIKE :q OR p.tags LIKE :q)',
          { q: `%${query}%` },
        )
        .take(limit)
        .getMany();
      return products.map((p) => ({
        type: 'product' as const,
        id: p.id,
        title: p.name,
        description: p.description || '',
        score: this.computeScore(
          query,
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
    orgId: string,
    query: string,
    limit: number,
  ): Promise<SearchResult[]> {
    try {
      const suppliers = await this.supplierRepo
        .createQueryBuilder('s')
        .where(
          orgId
            ? '(s.org_id = :orgId OR s.verification_status = :verified)'
            : 's.verification_status = :verified',
          orgId ? { orgId, verified: 'verified' } : { verified: 'verified' },
        )
        .andWhere(
          '(s.company_name LIKE :q OR s.main_products LIKE :q OR s.region LIKE :q)',
          { q: `%${query}%` },
        )
        .take(limit)
        .getMany();
      return suppliers.map((s) => ({
        type: 'supplier' as const,
        id: s.id,
        title: s.company_name || '',
        description: Array.isArray(s.main_products)
          ? s.main_products.join(', ')
          : s.main_products || '',
        score: this.computeScore(
          query,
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
    orgId: string,
    prefix: string,
    limit: number = 10,
  ): Promise<string[]> {
    const trimmed = prefix.trim();
    if (trimmed.length < 2) return [];
    const products = await this.productRepo
      .createQueryBuilder('p')
      .select('DISTINCT p.name', 'name')
      .where('p.organization_id = :orgId', { orgId })
      .andWhere('p.name LIKE :prefix', { prefix: `${trimmed}%` })
      .limit(limit)
      .getRawMany();
    const suggestions = products.map((p: any) => p.name);
    const synonymSuggestions = await this.synonymRepo
      .createQueryBuilder('s')
      .where('s.term LIKE :prefix OR s.synonyms LIKE :prefix', {
        prefix: `${trimmed}%`,
      })
      .limit(5)
      .getMany();
    for (const syn of synonymSuggestions) {
      if (
        syn.term.toLowerCase().startsWith(trimmed.toLowerCase()) &&
        !suggestions.includes(syn.term)
      ) {
        suggestions.push(syn.term);
      }
    }
    return suggestions.slice(0, limit);
  }

  // ============================================================
  // Synonyms
  // ============================================================

  async addSynonym(
    term: string,
    synonyms: string[],
    scope: 'global' | 'industry' | 'org' = 'global',
    industry?: string,
    orgId?: string,
  ): Promise<SearchSynonym> {
    const existing = await this.synonymRepo.findOne({ where: { term, scope } });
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

  async getSynonyms(term: string): Promise<string[]> {
    const exact = await this.synonymRepo.find({ where: { term } });
    const allRows = await this.synonymRepo.find();
    const matching = allRows.filter(
      (s) =>
        s.term === term ||
        (Array.isArray(s.synonyms) && s.synonyms.includes(term)),
    );
    const result = new Set<string>([term]);
    for (const s of matching) {
      result.add(s.term);
      for (const syn of s.synonyms || []) result.add(syn);
    }
    return Array.from(result);
  }

  async expandQuery(query: string): Promise<string> {
    const normalizedQuery = (query || '').trim();
    if (!normalizedQuery) return '';

    const words = normalizedQuery.split(/\s+/);
    const expanded = new Set<string>([normalizedQuery]);
    for (const word of words) {
      const synonyms = await this.getSynonyms(word);
      if (synonyms.length > 1) {
        const orGroup = synonyms.map((s) => `"${s}"`).join(' OR ');
        expanded.add(`(${orGroup})`);
      }
    }
    return Array.from(expanded).join(' ');
  }

  // ============================================================
  // Search History & Analytics
  // ============================================================

  async recordSearch(
    orgId: string,
    query: string,
    resultCount: number,
    userId?: string,
  ): Promise<void> {
    const normalizedQuery = (query || '').trim().toLowerCase();
    if (!normalizedQuery) return;

    const history = this.historyRepo.create({
      organization_id: orgId,
      user_id: userId,
      query: normalizedQuery,
      result_count: resultCount,
    });
    await this.historyRepo.save(history);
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
}
