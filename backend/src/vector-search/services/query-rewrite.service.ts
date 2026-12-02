import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SearchAnalyticsEntity } from '../entities/search-analytics.entity';
import { VectorSearchEntity } from '../entities/vector-search.entity';

export interface QueryRewriteRequest {
  query: string;
  context?: Record<string, any>;
  organizationId: string;
  userId?: string;
  maxRewrites?: number;
}

export interface QueryRewriteResponse {
  originalQuery: string;
  rewrittenQuery: string;
  rewrites: QueryRewrite[];
  confidence: number;
}

export interface QueryRewrite {
  type: 'expansion' | 'correction' | 'synonym' | 'completion' | 'clarification' | 'decomposition';
  original: string;
  rewritten: string;
  confidence: number;
  explanation: string;
}

export interface QueryExpansion {
  synonyms: string[];
  relatedTerms: string[];
  categories: string[];
  entities: string[];
}

@Injectable()
export class QueryRewriteService {
  private readonly logger = new Logger(QueryRewriteService.name);
  private synonymCache: Map<string, string[]> = new Map();
  private commonTypos: Map<string, string> = new Map();

  constructor(
    @InjectRepository(SearchAnalyticsEntity)
    private readonly analyticsRepo: Repository<SearchAnalyticsEntity>,
    @InjectRepository(VectorSearchEntity)
    private readonly vectorSearchRepo: Repository<VectorSearchEntity>,
  ) {
    this.initializeCommonTypos();
  }

  private initializeCommonTypos() {
    const typos: Record<string, string> = {
      'recieve': 'receive',
      'seperate': 'separate',
      'definately': 'definitely',
      'occured': 'occurred',
      'accomodate': 'accommodate',
      'maintainance': 'maintenance',
      'recomend': 'recommend',
      'priviledge': 'privilege',
      'questionaire': 'questionnaire',
      'refering': 'referring',
      'sucess': 'success',
      'sucessful': 'successful',
      'neccessary': 'necessary',
      'buisness': 'business',
      'calender': 'calendar',
      'enviroment': 'environment',
      'goverment': 'government',
      'independant': 'independent',
      'knowlege': 'knowledge',
      'liason': 'liaison',
      'manuever': 'maneuver',
      'noticable': 'noticeable',
      'occassion': 'occasion',
      'persistant': 'persistent',
      'prefered': 'preferred',
      'pronounciation': 'pronunciation',
      'relevent': 'relevant',
      'resistence': 'resistance',
      'restaraunt': 'restaurant',
      'rythm': 'rhythm',
      'sandwhich': 'sandwich',
      'suprise': 'surprise',
      'tommorow': 'tomorrow',
      'truely': 'truly',
      'untill': 'until',
      'vaccum': 'vacuum',
      'wich': 'which',
      'writting': 'writing',
    };

    for (const [typo, correct] of Object.entries(typos)) {
      this.commonTypos.set(typo, correct);
    }
  }

  async rewriteQuery(query: string, context?: Record<string, any>): Promise<QueryRewriteResponse> {
    const rewrites: QueryRewrite[] = [];
    let rewrittenQuery = query;
    let totalConfidence = 0;

    const correctionRewrite = this.correctTypos(query);
    if (correctionRewrite) {
      rewrites.push(correctionRewrite);
      rewrittenQuery = correctionRewrite.rewritten;
      totalConfidence += correctionRewrite.confidence;
    }

    const expansionRewrite = await this.expandQuery(rewrittenQuery, context);
    if (expansionRewrite) {
      rewrites.push(expansionRewrite);
      rewrittenQuery = expansionRewrite.rewritten;
      totalConfidence += expansionRewrite.confidence;
    }

    const synonymRewrite = await this.applySynonyms(rewrittenQuery, context);
    if (synonymRewrite) {
      rewrites.push(synonymRewrite);
      rewrittenQuery = synonymRewrite.rewritten;
      totalConfidence += synonymRewrite.confidence;
    }

    const clarificationRewrite = this.clarifyQuery(rewrittenQuery, context);
    if (clarificationRewrite) {
      rewrites.push(clarificationRewrite);
      rewrittenQuery = clarificationRewrite.rewritten;
      totalConfidence += clarificationRewrite.confidence;
    }

    const completionRewrite = await this.completeQuery(rewrittenQuery, context);
    if (completionRewrite) {
      rewrites.push(completionRewrite);
      rewrittenQuery = completionRewrite.rewritten;
      totalConfidence += completionRewrite.confidence;
    }

    const avgConfidence = rewrites.length > 0 ? totalConfidence / rewrites.length : 1.0;

    return {
      originalQuery: query,
      rewrittenQuery,
      rewrites,
      confidence: Math.min(avgConfidence, 1.0),
    };
  }

  private correctTypos(query: string): QueryRewrite | null {
    const words = query.split(/\s+/);
    let corrected = false;
    const correctedWords = words.map(word => {
      const lower = word.toLowerCase().replace(/[^\w]/g, '');
      if (this.commonTypos.has(lower)) {
        corrected = true;
        const correction = this.commonTypos.get(lower)!;
        return word.replace(new RegExp(lower, 'i'), correction);
      }
      return word;
    });

    if (corrected) {
      return {
        type: 'correction',
        original: query,
        rewritten: correctedWords.join(' '),
        confidence: 0.9,
        explanation: 'Corrected common spelling errors',
      };
    }
    return null;
  }

  private async expandQuery(query: string, context?: Record<string, any>): Promise<QueryRewrite | null> {
    const expansion = await this.getQueryExpansion(query, context);
    if (expansion.synonyms.length === 0 && expansion.relatedTerms.length === 0) {
      return null;
    }

    const expandedTerms = [
      ...expansion.synonyms.slice(0, 3),
      ...expansion.relatedTerms.slice(0, 2),
    ].filter(t => !query.toLowerCase().includes(t.toLowerCase()));

    if (expandedTerms.length === 0) return null;

    const rewritten = `${query} ${expandedTerms.join(' ')}`;

    return {
      type: 'expansion',
      original: query,
      rewritten,
      confidence: 0.7,
      explanation: `Expanded with synonyms: ${expansion.synonyms.slice(0, 3).join(', ')} and related terms: ${expansion.relatedTerms.slice(0, 2).join(', ')}`,
    };
  }

  private async applySynonyms(query: string, context?: Record<string, any>): Promise<QueryRewrite | null> {
    const domainSynonyms = this.getDomainSynonyms(context);
    let rewritten = query;
    let applied = false;

    for (const [term, synonyms] of Object.entries(domainSynonyms)) {
      const regex = new RegExp(`\\b${term}\\b`, 'gi');
      if (regex.test(query)) {
        const bestSynonym = synonyms[0];
        rewritten = rewritten.replace(regex, bestSynonym);
        applied = true;
      }
    }

    if (applied) {
      return {
        type: 'synonym',
        original: query,
        rewritten,
        confidence: 0.8,
        explanation: 'Applied domain-specific synonyms',
      };
    }
    return null;
  }

  private clarifyQuery(query: string, context?: Record<string, any>): QueryRewrite | null {
    const ambiguousTerms = [
      { term: 'it', clarification: 'the item' },
      { term: 'this', clarification: 'this item' },
      { term: 'that', clarification: 'that item' },
      { term: 'they', clarification: 'the suppliers' },
      { term: 'them', clarification: 'the products' },
    ];

    let rewritten = query;
    let clarified = false;

    for (const { term, clarification } of ambiguousTerms) {
      const regex = new RegExp(`\\b${term}\\b`, 'gi');
      if (regex.test(query) && context?.referencedEntity) {
        rewritten = rewritten.replace(regex, clarification);
        clarified = true;
      }
    }

    if (clarified) {
      return {
        type: 'clarification',
        original: query,
        rewritten,
        confidence: 0.6,
        explanation: 'Clarified ambiguous pronouns using context',
      };
    }
    return null;
  }

  private async completeQuery(query: string, context?: Record<string, any>): Promise<QueryRewrite | null> {
    const commonPatterns = [
      { pattern: /^how (to|do i) /i, completion: '' },
      { pattern: /^what (is|are) /i, completion: '' },
      { pattern: /^where (can i|is) /i, completion: '' },
      { pattern: /^when (is|will) /i, completion: '' },
    ];

    for (const { pattern, completion } of commonPatterns) {
      if (pattern.test(query)) {
        return {
          type: 'completion',
          original: query,
          rewritten: query,
          confidence: 0.5,
          explanation: 'Query appears to be a question, keeping as-is for semantic search',
        };
      }
    }

    const suggestions = await this.getPopularCompletions(query);
    if (suggestions.length > 0) {
      return {
        type: 'completion',
        original: query,
        rewritten: suggestions[0],
        confidence: 0.6,
        explanation: `Suggested completion based on popular searches: "${suggestions[0]}"`,
      };
    }

    return null;
  }

  private async getQueryExpansion(query: string, context?: Record<string, any>): Promise<QueryExpansion> {
    const words = query.toLowerCase().split(/\s+/).filter(w => w.length > 2);
    const synonyms: string[] = [];
    const relatedTerms: string[] = [];
    const categories: string[] = [];
    const entities: string[] = [];

    const domainTerms = this.getDomainVocabulary(context);

    for (const word of words) {
      if (domainTerms.synonyms[word]) {
        synonyms.push(...domainTerms.synonyms[word]);
      }
      if (domainTerms.related[word]) {
        relatedTerms.push(...domainTerms.related[word]);
      }
      if (domainTerms.categories[word]) {
        categories.push(...domainTerms.categories[word]);
      }
    }

    const popularTerms = await this.getPopularRelatedTerms(query);
    relatedTerms.push(...popularTerms);

    return {
      synonyms: [...new Set(synonyms)],
      relatedTerms: [...new Set(relatedTerms)],
      categories: [...new Set(categories)],
      entities: [...new Set(entities)],
    };
  }

  private getDomainVocabulary(context?: Record<string, any>): {
    synonyms: Record<string, string[]>;
    related: Record<string, string[]>;
    categories: Record<string, string[]>;
  } {
    const baseVocabulary = {
      synonyms: {
        'product': ['item', 'goods', 'merchandise', 'SKU', 'article'],
        'supplier': ['vendor', 'manufacturer', 'distributor', 'source', 'provider'],
        'purchase': ['buy', 'procure', 'order', 'acquire', 'source'],
        'inventory': ['stock', 'warehouse', 'supply', 'goods on hand'],
        'shipment': ['delivery', 'dispatch', 'consignment', 'freight'],
        'price': ['cost', 'rate', 'quote', 'quotation', 'pricing'],
        'quality': ['standard', 'grade', 'specification', 'spec'],
        'lead time': ['delivery time', 'turnaround', 'fulfillment time'],
        'contract': ['agreement', 'deal', 'arrangement', 'terms'],
        'specification': ['spec', 'specs', 'requirements', 'parameters'],
        'category': ['type', 'class', 'group', 'classification'],
        'brand': ['make', 'manufacturer', 'label', 'trademark'],
        'material': ['substance', 'component', 'raw material', 'input'],
        'component': ['part', 'element', 'module', 'subassembly'],
        'assembly': ['build', 'construction', 'fabrication', 'manufacturing'],
        'bom': ['bill of materials', 'parts list', 'component list'],
        'quote': ['quotation', 'estimate', 'proposal', 'bid'],
        'rfq': ['request for quote', 'request for quotation', 'enquiry'],
        'po': ['purchase order', 'order', 'buy order'],
        'invoice': ['bill', 'statement', 'request for payment'],
        'payment': ['pay', 'settlement', 'remittance', 'transaction'],
        'warehouse': ['storage', 'depot', 'facility', 'distribution center'],
        'logistics': ['transport', 'shipping', 'freight', 'distribution'],
        'customs': ['import', 'export', 'duty', 'tariff', 'clearance'],
        'compliance': ['regulation', 'standard', 'certification', 'conformity'],
        'audit': ['inspection', 'review', 'assessment', 'evaluation'],
        'risk': ['exposure', 'threat', 'vulnerability', 'hazard'],
        'sustainability': ['ESG', 'green', 'environmental', 'carbon footprint'],
        'carbon': ['emissions', 'CO2', 'greenhouse gas', 'carbon footprint'],
      },
      related: {
        'product': ['catalog', 'variant', 'attribute', 'specification', 'image'],
        'supplier': ['qualification', 'performance', 'scorecard', 'contract', 'rating'],
        'purchase': ['requisition', 'approval', 'budget', 'supplier', 'negotiation'],
        'inventory': ['replenishment', 'stockout', 'turnover', 'valuation', 'abc analysis'],
        'shipment': ['tracking', 'carrier', 'freight', 'customs', 'delivery'],
        'price': ['tier', 'discount', 'margin', 'markup', 'currency'],
        'quality': ['inspection', 'defect', 'ncr', 'capa', 'copq'],
        'lead time': ['forecast', 'demand', 'safety stock', 'reorder point'],
        'contract': ['rate contract', 'blanket order', 'amendment', 'renewal'],
        'specification': ['tolerance', 'standard', 'certification', 'test'],
        'category': ['hierarchy', 'taxonomy', 'classification', 'group'],
        'brand': ['manufacturer', 'authorized distributor', 'trademark'],
        'material': ['grade', 'specification', 'certification', 'supplier'],
        'component': ['bom', 'assembly', 'subassembly', 'routing'],
        'assembly': ['work order', 'routing', 'operation', 'work center'],
        'bom': ['explosion', 'implosion', 'where used', 'cost rollup'],
        'quote': ['comparison', 'evaluation', 'award', 'negotiation'],
        'rfq': ['supplier', 'specification', 'deadline', 'evaluation'],
        'po': ['acknowledgment', 'schedule', 'receipt', 'invoice'],
        'invoice': ['three-way match', 'payment', 'dispute', 'credit note'],
        'payment': ['terms', 'discount', 'schedule', 'reconciliation'],
        'warehouse': ['location', 'zone', 'bin', 'picking', 'packing'],
        'logistics': ['carrier', 'route', 'freight', 'tracking', 'delivery'],
        'customs': ['hs code', 'duty', 'origin', 'preference', 'declaration'],
        'compliance': ['regulation', 'audit', 'certification', 'documentation'],
        'audit': ['finding', 'corrective action', 'preventive action', 'report'],
        'risk': ['mitigation', 'monitoring', 'assessment', 'register'],
        'sustainability': ['carbon', 'energy', 'waste', 'water', 'social'],
        'carbon': ['scope 1', 'scope 2', 'scope 3', 'offset', 'reduction'],
      },
      categories: {
        'electronics': ['components', 'semiconductors', 'pcb', 'connectors', 'cables'],
        'mechanical': ['fasteners', 'bearings', 'motors', 'gears', 'shafts'],
        'chemical': ['raw materials', 'solvents', 'polymers', 'additives', 'catalysts'],
        'packaging': ['boxes', 'labels', 'tape', 'fillers', 'pallets'],
        'services': ['consulting', 'maintenance', 'calibration', 'testing', 'training'],
        'software': ['licenses', 'subscriptions', 'support', 'development', 'integration'],
      },
    };

    if (context?.domain) {
      const domainVocab = this.getDomainSpecificVocabulary(context.domain);
      return {
        synonyms: { ...baseVocabulary.synonyms, ...domainVocab.synonyms },
        related: { ...baseVocabulary.related, ...domainVocab.related },
        categories: { ...baseVocabulary.categories, ...domainVocab.categories },
      };
    }

    return baseVocabulary;
  }

  private getDomainSpecificVocabulary(domain: string): {
    synonyms: Record<string, string[]>;
    related: Record<string, string[]>;
    categories: Record<string, string[]>;
  } {
    const domains: Record<string, any> = {
      automotive: {
        synonyms: {
          'part': ['component', 'spare', 'replacement', 'OEM part'],
          'vehicle': ['automobile', 'car', 'truck', 'vehicle platform'],
          'model': ['variant', 'trim', 'version', 'derivative'],
        },
        related: {
          'part': ['VIN', 'fitment', 'interchange', 'supersession'],
          'vehicle': ['model year', 'engine', 'transmission', 'body style'],
        },
        categories: {
          'engine': ['block', 'head', 'pistons', 'valves', 'timing'],
          'transmission': ['gearbox', 'clutch', 'torque converter', 'differential'],
          'chassis': ['suspension', 'steering', 'brakes', 'wheels'],
          'electrical': ['ECU', 'sensors', 'wiring', 'battery', 'alternator'],
          'body': ['panels', 'doors', 'windows', 'trim', 'lighting'],
        },
      },
      electronics: {
        synonyms: {
          'component': ['part', 'device', 'chip', 'IC', 'semiconductor'],
          'board': ['PCB', 'PCBA', 'assembly', 'card'],
          'package': ['footprint', 'case', 'housing', 'form factor'],
        },
        related: {
          'component': ['datasheet', 'lifecycle', 'RoHS', 'REACH', 'MoQ'],
          'board': ['layers', 'thickness', 'finish', 'test', 'assembly'],
        },
        categories: {
          'passive': ['resistors', 'capacitors', 'inductors', 'crystals'],
          'active': ['ICs', 'transistors', 'diodes', 'MOSFETs'],
          'connectors': ['headers', 'terminals', 'sockets', 'cables'],
          'power': ['regulators', 'converters', 'batteries', 'protection'],
          'opto': ['LEDs', 'displays', 'sensors', 'couplers'],
        },
      },
      pharmaceutical: {
        synonyms: {
          'drug': ['medicine', 'pharmaceutical', 'API', 'active ingredient'],
          'batch': ['lot', 'manufacturing run', 'production batch'],
          'formulation': ['recipe', 'composition', 'dosage form'],
        },
        related: {
          'drug': ['IND', 'NDA', 'ANDA', 'GMP', 'stability'],
          'batch': ['COA', 'release', 'traceability', 'recall'],
        },
        categories: {
          'api': ['synthesis', 'purification', 'polymorph', 'particle size'],
          'excipient': ['binder', 'filler', 'disintegrant', 'lubricant'],
          'packaging': ['primary', 'secondary', 'tertiary', 'child-resistant'],
        },
      },
    };

    return domains[domain] || { synonyms: {}, related: {}, categories: {} };
  }

  private getDomainSynonyms(context?: Record<string, any>): Record<string, string[]> {
    const vocab = this.getDomainVocabulary(context);
    return vocab.synonyms;
  }

  private async getPopularRelatedTerms(query: string): Promise<string[]> {
    const words = query.toLowerCase().split(/\s+/).filter(w => w.length > 2);
    if (words.length === 0) return [];

    const results = await this.analyticsRepo
      .createQueryBuilder('a')
      .select('a.query')
      .where('a.hadClick = true')
      .andWhere('a.query ILIKE :pattern', { pattern: `%${words[0]}%` })
      .orderBy('a.createdAt', 'DESC')
      .limit(50)
      .getRawMany();

    const termFreq: Record<string, number> = {};
    for (const row of results) {
      const terms = row.query.toLowerCase().split(/\s+/).filter((w: string) => w.length > 2 && !words.includes(w));
      for (const term of terms) {
        termFreq[term] = (termFreq[term] || 0) + 1;
      }
    }

    return Object.entries(termFreq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([term]) => term);
  }

  private async getPopularCompletions(partialQuery: string): Promise<string[]> {
    const results = await this.analyticsRepo
      .createQueryBuilder('a')
      .select('DISTINCT a.query')
      .where('a.query ILIKE :pattern', { pattern: `${partialQuery}%` })
      .andWhere('a.hadClick = true')
      .orderBy('a.createdAt', 'DESC')
      .limit(5)
      .getRawMany();

    return results.map(r => r.query);
  }

  async learnFromFeedback(
    originalQuery: string,
    rewrittenQuery: string,
    clickedResultId: string,
    organizationId: string,
  ): Promise<void> {
    const key = `${originalQuery}->${rewrittenQuery}`;
    this.logger.debug(`Learning from feedback: ${key}, clicked: ${clickedResultId}`);
  }

  async getRewriteStats(organizationId: string): Promise<{
    totalRewrites: number;
    avgConfidence: number;
    byType: Record<string, number>;
  }> {
    return {
      totalRewrites: 0,
      avgConfidence: 0,
      byType: {},
    };
  }
}
