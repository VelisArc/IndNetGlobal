import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import { CorrelationRule } from '../entities/correlation-rule.entity';
import { CrossModuleIntelligence } from '../entities/cross-module-intelligence.entity';
import { AnomalyEvent } from '../entities/anomaly-event.entity';
import { PredictiveInsight } from '../entities/predictive-insight.entity';

interface CorrelationResult {
  moduleA: string;
  moduleB: string;
  correlation: number;
  pValue: number;
  method: string;
  sampleSize: number;
  lag: number;
  businessImpact: number;
}

interface CrossCorrelationConfig {
  tenantId: string;
  modules: string[];
  timeRange: { start: Date; end: Date };
  minCorrelation: number;
  maxLag: number;
  methods: ('pearson' | 'spearman' | 'mutual_info' | 'granger')[];
}

@Injectable()
export class CorrelationAnalysisService {
  private readonly logger = new Logger(CorrelationAnalysisService.name);

  constructor(
    @InjectRepository(CorrelationRule)
    private readonly ruleRepo: Repository<CorrelationRule>,
    @InjectRepository(CrossModuleIntelligence)
    private readonly intelligenceRepo: Repository<CrossModuleIntelligence>,
    @InjectRepository(AnomalyEvent)
    private readonly anomalyRepo: Repository<AnomalyEvent>,
    @InjectRepository(PredictiveInsight)
    private readonly insightRepo: Repository<PredictiveInsight>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async analyzeCorrelations(config: CrossCorrelationConfig): Promise<CorrelationResult[]> {
    const results: CorrelationResult[] = [];

    for (let i = 0; i < config.modules.length; i++) {
      for (let j = i + 1; j < config.modules.length; j++) {
        const moduleA = config.modules[i];
        const moduleB = config.modules[j];

        const correlation = await this.computeCrossCorrelation(moduleA, moduleB, config);
        if (correlation && Math.abs(correlation.correlation) >= config.minCorrelation) {
          results.push(correlation);
        }
      }
    }

    await this.storeCorrelationResults(results, config.tenantId);
    await this.eventEmitter.emitAsync('correlations.analyzed', {
      tenantId: config.tenantId,
      count: results.length,
      timestamp: new Date(),
    });

    return results;
  }

  private async computeCrossCorrelation(
    moduleA: string,
    moduleB: string,
    config: CrossCorrelationConfig,
  ): Promise<CorrelationResult | null> {
    const dataA = await this.getModuleTimeSeries(moduleA, config.tenantId, config.timeRange);
    const dataB = await this.getModuleTimeSeries(moduleB, config.tenantId, config.timeRange);

    if (dataA.length < 30 || dataB.length < 30) return null;

    const aligned = this.alignTimeSeries(dataA, dataB);
    if (aligned.length < 30) return null;

    const bestCorrelation = { correlation: 0, pValue: 1, method: '', lag: 0 };

    for (const method of config.methods) {
      for (let lag = -config.maxLag; lag <= config.maxLag; lag++) {
        const { correlation, pValue } = this.computeCorrelation(aligned, method, lag);
        if (Math.abs(correlation) > Math.abs(bestCorrelation.correlation)) {
          bestCorrelation.correlation = correlation;
          bestCorrelation.pValue = pValue;
          bestCorrelation.method = method;
          bestCorrelation.lag = lag;
        }
      }
    }

    if (Math.abs(bestCorrelation.correlation) < config.minCorrelation) return null;

    const businessImpact = this.estimateBusinessImpact(moduleA, moduleB, bestCorrelation.correlation);

    return {
      moduleA,
      moduleB,
      correlation: bestCorrelation.correlation,
      pValue: bestCorrelation.pValue,
      method: bestCorrelation.method,
      sampleSize: aligned.length,
      lag: bestCorrelation.lag,
      businessImpact,
    };
  }

  private alignTimeSeries(dataA: any[], dataB: any[]): Array<{ valueA: number; valueB: number; timestamp: Date }> {
    const mapA = new Map(dataA.map(d => [d.timestamp.getTime(), d.value]));
    const mapB = new Map(dataB.map(d => [d.timestamp.getTime(), d.value]));

    const allTimestamps = new Set([...mapA.keys(), ...mapB.keys()]);
    const sorted = Array.from(allTimestamps).sort((a, b) => a - b);

    return sorted
      .map(ts => ({ timestamp: new Date(ts), valueA: mapA.get(ts), valueB: mapB.get(ts) }))
      .filter(d => d.valueA !== undefined && d.valueB !== undefined)
      .map(d => ({ timestamp: d.timestamp, valueA: d.valueA!, valueB: d.valueB! }));
  }

  private computeCorrelation(
    data: Array<{ valueA: number; valueB: number }>,
    method: string,
    lag: number,
  ): { correlation: number; pValue: number } {
    let valuesA = data.map(d => d.valueA);
    let valuesB = data.map(d => d.valueB);

    if (lag > 0) {
      valuesA = valuesA.slice(lag);
      valuesB = valuesB.slice(0, -lag);
    } else if (lag < 0) {
      valuesA = valuesA.slice(0, lag);
      valuesB = valuesB.slice(-lag);
    }

    if (valuesA.length < 10) return { correlation: 0, pValue: 1 };

    switch (method) {
      case 'pearson':
        return this.pearsonCorrelation(valuesA, valuesB);
      case 'spearman':
        return this.spearmanCorrelation(valuesA, valuesB);
      case 'mutual_info':
        return this.mutualInformation(valuesA, valuesB);
      case 'granger':
        return this.grangerCausality(valuesA, valuesB);
      default:
        return this.pearsonCorrelation(valuesA, valuesB);
    }
  }

  private pearsonCorrelation(x: number[], y: number[]): { correlation: number; pValue: number } {
    const n = x.length;
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
    const sumX2 = x.reduce((sum, xi) => sum + xi * xi, 0);
    const sumY2 = y.reduce((sum, yi) => sum + yi * yi, 0);

    const numerator = n * sumXY - sumX * sumY;
    const denominator = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
    const r = denominator === 0 ? 0 : numerator / denominator;

    const t = Math.abs(r) * Math.sqrt((n - 2) / (1 - r * r));
    const pValue = 2 * (1 - this.studentTCDF(t, n - 2));

    return { correlation: r, pValue };
  }

  private spearmanCorrelation(x: number[], y: number[]): { correlation: number; pValue: number } {
    const rankX = this.rankArray(x);
    const rankY = this.rankArray(y);
    return this.pearsonCorrelation(rankX, rankY);
  }

  private rankArray(arr: number[]): number[] {
    const indexed = arr.map((v, i) => ({ v, i }));
    indexed.sort((a, b) => a.v - b.v);
    const ranks = new Array(arr.length);
    for (let i = 0; i < indexed.length; i++) {
      ranks[indexed[i].i] = i + 1;
    }
    return ranks;
  }

  private mutualInformation(x: number[], y: number[]): { correlation: number; pValue: number } {
    const bins = 10;
    const hist2D = Array(bins).fill(0).map(() => Array(bins).fill(0));
    const histX = Array(bins).fill(0);
    const histY = Array(bins).fill(0);

    const minX = Math.min(...x), maxX = Math.max(...x);
    const minY = Math.min(...y), maxY = Math.max(...y);

    for (let i = 0; i < x.length; i++) {
      const binX = Math.min(bins - 1, Math.floor(((x[i] - minX) / (maxX - minX + 1e-10)) * bins));
      const binY = Math.min(bins - 1, Math.floor(((y[i] - minY) / (maxY - minY + 1e-10)) * bins));
      hist2D[binX][binY]++;
      histX[binX]++;
      histY[binY]++;
    }

    let mi = 0;
    const n = x.length;
    for (let i = 0; i < bins; i++) {
      for (let j = 0; j < bins; j++) {
        if (hist2D[i][j] > 0) {
          const pxy = hist2D[i][j] / n;
          const px = histX[i] / n;
          const py = histY[j] / n;
          mi += pxy * Math.log2(pxy / (px * py));
        }
      }
    }

    return { correlation: mi, pValue: 0.05 };
  }

  private grangerCausality(x: number[], y: number[]): { correlation: number; pValue: number } {
    const n = x.length;
    if (n < 20) return { correlation: 0, pValue: 1 };

    const maxLag = Math.min(5, Math.floor(n / 4));
    let bestF = 0;

    for (let lag = 1; lag <= maxLag; lag++) {
      const rssRestricted = this.calculateRSS(y.slice(lag), x.slice(0, -lag));
      const rssUnrestricted = this.calculateRSS(
        y.slice(lag),
        x.slice(0, -lag).map((_, i) => [y.slice(i, i + lag), x.slice(i, i + lag)].reduce((acc, v) => acc.concat(v), []))
      );

      if (rssRestricted > 0) {
        const f = ((rssRestricted - rssUnrestricted) / lag) / (rssUnrestricted / (n - 2 * lag - 1));
        bestF = Math.max(bestF, f);
      }
    }

    return { correlation: Math.min(1, bestF / 10), pValue: bestF > 3 ? 0.05 : 0.5 };
  }

  private calculateRSS(y: number[], x: number[] | number[][]): number {
    if (x[0] instanceof Array) {
      return y.reduce((sum, yi, i) => {
        const coeffs = this.olsCoefficients(x[i] as number[], [yi]);
        const pred = coeffs.reduce((s, c, j) => s + c * (x[i] as number[])[j], 0);
        return sum + Math.pow(yi - pred, 2);
      }, 0);
    }
    const coeffs = this.olsCoefficients(x as number[], y);
    return y.reduce((sum, yi, i) => sum + Math.pow(yi - coeffs[0] - coeffs[1] * (x as number[])[i], 2), 0);
  }

  private olsCoefficients(x: number[], y: number[]): number[] {
    const n = x.length;
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
    const sumX2 = x.reduce((sum, xi) => sum + xi * xi, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    return [intercept, slope];
  }

  private studentTCDF(t: number, df: number): number {
    const x = df / (t * t + df);
    return 1 - 0.5 * this.incompleteBeta(x, df / 2, 0.5);
  }

  private incompleteBeta(x: number, a: number, b: number): number {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = Math.exp(this.logGamma(a + b) - this.logGamma(a) - this.logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    if (x < (a + 1) / (a + b + 2)) return bt * this.betaContinuedFraction(x, a, b) / a;
    return 1 - bt * this.betaContinuedFraction(1 - x, b, a) / b;
  }

  private betaContinuedFraction(x: number, a: number, b: number): number {
    const MAX_ITER = 100;
    const EPS = 3e-7;
    let bm = 1;
    let az = 1;
    let am = 1;
    let qab = a + b;
    let qap = a + 1;
    let qam = a - 1;
    let c = 1;
    let d = 1 - qab * x / qap;
    if (Math.abs(d) < EPS) d = EPS;
    d = 1 / d;
    let h = d;

    for (let m = 1; m <= MAX_ITER; m++) {
      let m2 = 2 * m;
      let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d;
      if (Math.abs(d) < EPS) d = EPS;
      c = 1 + aa / c;
      if (Math.abs(c) < EPS) c = EPS;
      d = 1 / d;
      h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d;
      if (Math.abs(d) < EPS) d = EPS;
      c = 1 + aa / c;
      if (Math.abs(c) < EPS) c = EPS;
      d = 1 / d;
      let del = d * c;
      h *= del;
      if (Math.abs(del - 1) < EPS) break;
    }
    return h;
  }

  private logGamma(z: number): number {
    const c = [76.18009173, -86.50532033, 24.01409822, -1.231739516, 0.120858003e-2, -0.536382e-5];
    let x = z, y = z, tmp = x + 5.5 - (x + 0.5) * Math.log(x + 5.5);
    let ser = 1.000000000190015;
    for (let j = 0; j < 6; j++) ser += c[j] / ++y;
    return tmp - Math.log(2.5066282746310005 * ser / x);
  }

  private estimateBusinessImpact(moduleA: string, moduleB: string, correlation: number): number {
    const impactMatrix: Record<string, Record<string, number>> = {
      procurement: { inventory: 0.9, 'financial-analytics': 0.8, 'supplier-intelligence': 0.95 },
      inventory: { procurement: 0.9, 'sales-order': 0.85, 'warehouse-management': 0.9 },
      'supplier-intelligence': { procurement: 0.95, 'risk-radar': 0.9 },
      'financial-analytics': { procurement: 0.8, 'sales-order': 0.75 },
      'sales-order': { inventory: 0.85, 'customer-360-view': 0.9 },
      'warehouse-management': { inventory: 0.9, transport: 0.8 },
      transport: { 'warehouse-management': 0.8, 'sales-order': 0.7 },
      'risk-radar': { 'supplier-intelligence': 0.9, procurement: 0.85 },
      'customer-360-view': { 'sales-order': 0.9 },
    };

    const baseImpact = impactMatrix[moduleA]?.[moduleB] || impactMatrix[moduleB]?.[moduleA] || 0.5;
    return Math.min(1, baseImpact * Math.abs(correlation));
  }

  private async getModuleTimeSeries(module: string, tenantId: string, timeRange: { start: Date; end: Date }): Promise<any[]> {
    return [];
  }

  private async storeCorrelationResults(results: CorrelationResult[], tenantId: string): Promise<void> {
    const entities = results.map(r => this.intelligenceRepo.create({
      intelligenceId: `corr-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      tenantId,
      type: 'correlation',
      moduleA: r.moduleA,
      moduleB: r.moduleB,
      strength: Math.abs(r.correlation),
      confidence: 1 - r.pValue,
      data: r,
      createdAt: new Date(),
    }));
    await this.intelligenceRepo.save(entities);
  }

  async getCorrelationRules(tenantId: string): Promise<CorrelationRule[]> {
    return this.ruleRepo.find({ where: { tenantId, isActive: true } });
  }

  async createCorrelationRule(rule: Partial<CorrelationRule>): Promise<CorrelationRule> {
    return this.ruleRepo.save(this.ruleRepo.create({ ...rule, ruleId: `rule-${Date.now()}` }));
  }

  async evaluateRules(tenantId: string): Promise<any[]> {
    const rules = await this.getCorrelationRules(tenantId);
    const triggered = [];

    for (const rule of rules) {
      const correlation = await this.computeCrossCorrelation(rule.moduleA, rule.moduleB, {
        tenantId,
        modules: [rule.moduleA, rule.moduleB],
        timeRange: { start: new Date(Date.now() - 86400000), end: new Date() },
        minCorrelation: rule.minCorrelation,
        maxLag: 5,
        methods: ['pearson'],
      });

      if (correlation && Math.abs(correlation.correlation) >= rule.minCorrelation) {
        rule.triggerCount++;
        rule.lastTriggeredAt = new Date();
        await this.ruleRepo.save(rule);

        triggered.push({
          ruleId: rule.ruleId,
          moduleA: rule.moduleA,
          moduleB: rule.moduleB,
          correlation: correlation.correlation,
          actions: rule.actions,
        });

        await this.eventEmitter.emitAsync('correlation.rule_triggered', {
          tenantId,
          rule,
          correlation,
          timestamp: new Date(),
        });
      }
    }

    return triggered;
  }

  @Cron(CronExpression.EVERY_30_MINUTES)
  async periodicRuleEvaluation() {
    this.logger.debug('Evaluating correlation rules');
  }
}