import {
  calculateRankingScore,
  calculateTrendingScore,
  calculateRecommendationScore,
  optimizePricing,
  calculateMarketplaceMetrics,
  calculateBayesianAverage,
  calculateWilsonScore,
  detectFraudulentReviews,
  calculateOptimalDigitalInventory,
  calculateABTestSignificance,
  calculateCohortRetention,
} from './ai-agent-marketplace-math.util';

describe('AiAgentMarketplaceMathUtil', () => {
  describe('calculateRankingScore', () => {
    it('should calculate ranking score with all factors', () => {
      const factors = {
        downloads: 5000,
        installs: 2000,
        rating: 4.5,
        reviewCount: 50,
        recencyDays: 30,
        verificationStatus: true,
        featuredStatus: true,
      };

      const score = calculateRankingScore(factors);
      expect(score).toBeGreaterThan(0);
      expect(score).toBeLessThanOrEqual(1);
    });

    it('should return 0 for minimal factors', () => {
      const factors = {
        downloads: 0,
        installs: 0,
        rating: 0,
        reviewCount: 0,
        recencyDays: 365,
        verificationStatus: false,
        featuredStatus: false,
      };

      const score = calculateRankingScore(factors);
      expect(score).toBe(0);
    });

    it('should return high score for optimal factors', () => {
      const factors = {
        downloads: 10000,
        installs: 5000,
        rating: 5,
        reviewCount: 100,
        recencyDays: 0,
        verificationStatus: true,
        featuredStatus: true,
      };

      const score = calculateRankingScore(factors);
      expect(score).toBeCloseTo(1, 1);
    });
  });

  describe('calculateTrendingScore', () => {
    it('should calculate positive trending score for growth', () => {
      const current = { installs: 100, views: 1000, downloads: 50 };
      const previous = { installs: 50, views: 500, downloads: 25 };

      const score = calculateTrendingScore(current, previous, 24);
      expect(score).toBeGreaterThan(0);
    });

    it('should return 0 for no growth', () => {
      const current = { installs: 100, views: 1000, downloads: 50 };
      const previous = { installs: 100, views: 1000, downloads: 50 };

      const score = calculateTrendingScore(current, previous, 24);
      expect(score).toBe(0);
    });

    it('should return 0 for decline', () => {
      const current = { installs: 50, views: 500, downloads: 25 };
      const previous = { installs: 100, views: 1000, downloads: 50 };

      const score = calculateTrendingScore(current, previous, 24);
      expect(score).toBe(0);
    });
  });

  describe('calculateRecommendationScore', () => {
    it('should calculate recommendation score with all factors', () => {
      const userProfile = {
        installedTypes: ['agent_template'],
        installedCategories: ['automation'],
        preferredPriceRange: { min: 0, max: 100 },
        ratingHistory: [{ itemId: 'item1', rating: 5 }],
      };

      const item = {
        id: 'item2',
        type: 'agent_template',
        category: 'automation',
        price: 50,
        licenseType: 'paid',
        averageRating: 4.5,
        tags: ['automation', 'ai'],
      };

      const collaborativeData = {
        similarUsers: [
          { userId: 'user2', similarity: 0.8, installedItems: ['item2'] },
        ],
        itemSimilarities: [
          { itemId: 'item1', similarity: 0.7 },
        ],
      };

      const result = calculateRecommendationScore(userProfile, item, collaborativeData);
      expect(result.itemId).toBe('item2');
      expect(result.score).toBeGreaterThan(0);
      expect(result.factors.contentSimilarity).toBeGreaterThan(0);
    });
  });

  describe('optimizePricing', () => {
    it('should optimize pricing based on historical data', () => {
      const historicalData = [
        { price: 10, sales: 100, revenue: 1000, period: '2024-01' },
        { price: 15, sales: 80, revenue: 1200, period: '2024-02' },
        { price: 20, sales: 50, revenue: 1000, period: '2024-03' },
        { price: 25, sales: 30, revenue: 750, period: '2024-04' },
      ];

      const result = optimizePricing(historicalData, 20, {
        fixedCost: 100,
        variableCostPerUnit: 2,
      }, {
        competitorPrices: [15, 18, 22],
        marketSize: 10000,
        priceSensitivity: 0.5,
      });

      expect(result.suggestedPrice).toBeGreaterThan(0);
      expect(result.priceElasticity).toBeLessThan(0); // Negative elasticity expected
      expect(result.revenueProjection.monthly).toBeGreaterThan(0);
    });
  });

  describe('calculateMarketplaceMetrics', () => {
    it('should calculate marketplace metrics', () => {
      const items = [
        { status: 'published', price: 100, licenseType: 'paid', installCount: 50, downloadCount: 100, averageRating: 4.5, reviewCount: 10, createdAt: new Date() },
        { status: 'published', price: 0, licenseType: 'free', installCount: 200, downloadCount: 500, averageRating: 4.0, reviewCount: 50, createdAt: new Date() },
      ];

      const purchases = [
        { amount: 100, status: 'completed', createdAt: new Date(), organizationId: 'org1' },
        { amount: 100, status: 'completed', createdAt: new Date(), organizationId: 'org2' },
      ];

      const installations = [
        { itemId: 'item1', organizationId: 'org1', status: 'active', installedAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000) },
        { itemId: 'item2', organizationId: 'org2', status: 'uninstalled', installedAt: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000), uninstalledAt: new Date() },
      ];

      const metrics = calculateMarketplaceMetrics(items, purchases, installations);
      expect(metrics.totalItems).toBe(2);
      expect(metrics.publishedItems).toBe(2);
      expect(metrics.totalRevenue).toBe(200);
      expect(metrics.averageRating).toBeGreaterThan(0);
    });
  });

  describe('calculateBayesianAverage', () => {
    it('should calculate Bayesian average', () => {
      const result = calculateBayesianAverage(5, 1, 4, 100, 10);
      expect(result).toBeGreaterThan(4);
      expect(result).toBeLessThan(5);
    });

    it('should approach global average with few reviews', () => {
      const result = calculateBayesianAverage(5, 1, 3, 100, 10);
      expect(result).toBeCloseTo(3.18, 1);
    });

    it('should approach item average with many reviews', () => {
      const result = calculateBayesianAverage(4.5, 100, 3, 100, 10);
      expect(result).toBeCloseTo(4.5, 1);
    });
  });

  describe('calculateWilsonScore', () => {
    it('should calculate Wilson score interval', () => {
      const result = calculateWilsonScore(80, 100, 0.95);
      expect(result.lower).toBeGreaterThan(0.7);
      expect(result.upper).toBeLessThan(0.9);
      expect(result.score).toBeGreaterThan(result.lower);
      expect(result.score).toBeLessThan(result.upper);
    });

    it('should handle zero ratings', () => {
      const result = calculateWilsonScore(0, 0, 0.95);
      expect(result.score).toBe(0.5);
    });

    it('should handle all positive ratings', () => {
      const result = calculateWilsonScore(100, 100, 0.95);
      expect(result.lower).toBeGreaterThan(0.95);
      expect(result.upper).toBe(1);
    });
  });

  describe('detectFraudulentReviews', () => {
    it('should detect high-risk reviews', () => {
      const reviews = [
        { id: 'r1', rating: 5, userId: 'u1', createdAt: new Date(), content: 'Great product!' },
        { id: 'r2', rating: 5, userId: 'u1', createdAt: new Date(Date.now() - 1000), content: 'Great product!' },
        { id: 'r3', rating: 1, userId: 'u2', createdAt: new Date(), content: 'Terrible!' },
      ];

      const userActivity = new Map([
        ['u1', { reviewCount: 15, avgRating: 4.9, timeSpan: 3600000 }],
        ['u2', { reviewCount: 1, avgRating: 1, timeSpan: 0 }],
      ]);

      const results = detectFraudulentReviews(reviews, userActivity);
      expect(results.length).toBe(3);
      expect(results[0].riskScore).toBeGreaterThan(0.2);
      expect(results[1].riskScore).toBeGreaterThan(0.2);
    });
  });

  describe('calculateOptimalDigitalInventory', () => {
    it('should calculate inventory parameters', () => {
      const salesHistory = [
        { period: '2024-01', sales: 100 },
        { period: '2024-02', sales: 120 },
        { period: '2024-03', sales: 90 },
        { period: '2024-04', sales: 110 },
      ];

      const result = calculateOptimalDigitalInventory(salesHistory, 0, 0.99, 0.01);
      expect(result.reorderPoint).toBeGreaterThan(0);
      expect(result.orderQuantity).toBeGreaterThan(0);
      expect(result.safetyStock).toBeGreaterThanOrEqual(0);
    });
  });

  describe('calculateABTestSignificance', () => {
    it('should detect significant difference', () => {
      const result = calculateABTestSignificance(
        { visitors: 1000, conversions: 100 },
        { visitors: 1000, conversions: 150 },
      );

      expect(result.pValue).toBeLessThan(0.05);
      expect(result.significant).toBe(true);
      expect(result.lift).toBe(0.5);
    });

    it('should not detect significance with small difference', () => {
      const result = calculateABTestSignificance(
        { visitors: 100, conversions: 10 },
        { visitors: 100, conversions: 12 },
      );

      expect(result.pValue).toBeGreaterThan(0.05);
      expect(result.significant).toBe(false);
    });
  });

  describe('calculateCohortRetention', () => {
    it('should calculate cohort retention rates', () => {
      const cohorts = [
        {
          cohortDate: new Date('2024-01-01'),
          users: [
            { userId: 'u1', activityDates: [new Date('2024-01-15'), new Date('2024-02-15')] },
            { userId: 'u2', activityDates: [new Date('2024-01-20')] },
            { userId: 'u3', activityDates: [new Date('2024-01-10'), new Date('2024-02-10'), new Date('2024-03-10')] },
          ],
        },
      ];

      const results = calculateCohortRetention(cohorts, 3);
      expect(results.length).toBe(4); // Periods 0-3
      expect(results[0].retentionRate).toBe(1); // All active in period 0
      expect(results[1].retentionRate).toBeLessThanOrEqual(1);
    });
  });
});