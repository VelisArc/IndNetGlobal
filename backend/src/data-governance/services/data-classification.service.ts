import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import { DataClassification, ClassificationLevel, ClassificationCategory } from '../entities/data-classification.entity';
import { DataPolicy } from '../entities/data-policy.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export interface ClassificationResult {
  classification: DataClassification;
  confidence: number;
  matchedRules: string[];
  suggestedLevel: ClassificationLevel;
  suggestedCategory: ClassificationCategory;
}

export interface AutoClassificationRule {
  fieldPattern: string;
  valuePattern: string;
  classificationLevel: ClassificationLevel;
  classificationCategory: ClassificationCategory;
  confidence: number;
}

@Injectable()
export class DataClassificationService {
  private readonly logger = new Logger(DataClassificationService.name);

  private readonly piiPatterns = [
    { pattern: /\b\d{3}-\d{2}-\d{4}\b/, type: 'ssn', level: ClassificationLevel.RESTRICTED, category: ClassificationCategory.PERSONAL },
    { pattern: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/, type: 'credit_card', level: ClassificationLevel.RESTRICTED, category: ClassificationCategory.FINANCIAL },
    { pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/, type: 'email', level: ClassificationLevel.CONFIDENTIAL, category: ClassificationCategory.PERSONAL },
    { pattern: /\b\d{10}\b/, type: 'phone', level: ClassificationLevel.CONFIDENTIAL, category: ClassificationCategory.PERSONAL },
    { pattern: /\b\d{5}(-\d{4})?\b/, type: 'zip_code', level: ClassificationLevel.INTERNAL, category: ClassificationCategory.PERSONAL },
    { pattern: /\b[A-Z]{2}\d{6,}\b/, type: 'passport', level: ClassificationLevel.RESTRICTED, category: ClassificationCategory.PERSONAL },
    { pattern: /\b\d{9}\b/, type: 'ein', level: ClassificationLevel.CONFIDENTIAL, category: ClassificationCategory.FINANCIAL },
  ];

  private readonly phiPatterns = [
    { pattern: /\b\d{3}-\d{2}-\d{4}\b/, type: 'ssn', level: ClassificationLevel.RESTRICTED, category: ClassificationCategory.HEALTH },
    { pattern: /\bMRN\d{6,}\b/i, type: 'medical_record_number', level: ClassificationLevel.RESTRICTED, category: ClassificationCategory.HEALTH },
  ];

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    @InjectRepository(DataClassification)
    private readonly classificationRepo: Repository<DataClassification>,
    @InjectRepository(DataPolicy)
    private readonly policyRepo: Repository<DataPolicy>,
  ) {}

  async classifyData(data: {
    organizationId: string;
    systemName: string;
    entityName: string;
    fieldName?: string;
    dataType?: string;
    sampleValues: any[];
    existingClassificationId?: string;
  }): Promise<ClassificationResult> {
    const { organizationId, systemName, entityName, fieldName, dataType, sampleValues, existingClassificationId } = data;

    // Check for existing classification
    if (existingClassificationId) {
      const existing = await this.classificationRepo.findOne({ where: { id: existingClassificationId } });
      if (existing) {
        return this.updateClassificationFromSamples(existing, sampleValues);
      }
    }

    // Check for existing classification on this entity/field
    const existing = await this.classificationRepo.findOne({
      where: {
        organization_id: organizationId,
        system_name: systemName,
        entity_name: entityName,
        field_name: fieldName || null,
        is_active: true,
      },
    });

    if (existing) {
      return this.updateClassificationFromSamples(existing, sampleValues);
    }

    // Analyze sample values to determine classification
    const analysis = this.analyzeSamples(sampleValues, fieldName, dataType);

    // Create new classification
    const classification = this.classificationRepo.create({
      organization_id: organizationId,
      name: `${systemName}.${entityName}${fieldName ? `.${fieldName}` : ''}`,
      description: `Auto-classified based on sample data analysis`,
      level: analysis.suggestedLevel,
      category: analysis.suggestedCategory,
      system_name: systemName,
      entity_name: entityName,
      field_name: fieldName,
      data_type: dataType,
      contains_pii: analysis.containsPii,
      contains_phi: analysis.containsPhi,
      contains_pci: analysis.containsPci,
      contains_credentials: analysis.containsCredentials,
      pii_type: analysis.piiTypes.join(', ') || null,
      encryption_required: analysis.suggestedLevel === ClassificationLevel.RESTRICTED || analysis.suggestedLevel === ClassificationLevel.TOP_SECRET,
      masking_required: analysis.suggestedLevel === ClassificationLevel.CONFIDENTIAL || analysis.suggestedLevel === ClassificationLevel.RESTRICTED,
      risk_score: this.calculateRiskScore(analysis),
      business_criticality: this.determineBusinessCriticality(analysis),
      classified_by_id: 'system',
      classified_at: new Date(),
      next_review_due_at: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      is_active: true,
      auto_classification_rules: analysis.matchedRules.map(rule => ({
        field_pattern: rule.fieldPattern,
        value_pattern: rule.valuePattern,
        confidence: rule.confidence,
      })),
      metadata: {
        sample_analysis: analysis,
        sample_count: sampleValues.length,
      },
    });

    const saved = await this.classificationRepo.save(classification);

    return {
      classification: saved,
      confidence: analysis.confidence,
      matchedRules: analysis.matchedRules.map(r => `${r.fieldPattern}:${r.valuePattern}`),
      suggestedLevel: analysis.suggestedLevel,
      suggestedCategory: analysis.suggestedCategory,
    };
  }

  private analyzeSamples(samples: any[], fieldName?: string, dataType?: string): {
    suggestedLevel: ClassificationLevel;
    suggestedCategory: ClassificationCategory;
    containsPii: boolean;
    containsPhi: boolean;
    containsPci: boolean;
    containsCredentials: boolean;
    piiTypes: string[];
    matchedRules: AutoClassificationRule[];
    confidence: number;
  } {
    let suggestedLevel = ClassificationLevel.INTERNAL;
    let suggestedCategory = ClassificationCategory.OPERATIONAL;
    let containsPii = false;
    let containsPhi = false;
    let containsPci = false;
    let containsCredentials = false;
    const piiTypes: string[] = [];
    const matchedRules: AutoClassificationRule[] = [];

    // Field name analysis
    const fieldNameLower = fieldName?.toLowerCase() || '';
    const sensitiveFieldPatterns = [
      { pattern: /password|secret|token|key|credential/i, level: ClassificationLevel.RESTRICTED, category: ClassificationCategory.SYSTEM, type: 'credential', confidence: 0.95 },
      { pattern: /ssn|social.security/i, level: ClassificationLevel.RESTRICTED, category: ClassificationCategory.PERSONAL, type: 'ssn', confidence: 0.95 },
      { pattern: /credit.card|card.number|cvc|cvv/i, level: ClassificationLevel.RESTRICTED, category: ClassificationCategory.FINANCIAL, type: 'credit_card', confidence: 0.95 },
      { pattern: /email|e.mail/i, level: ClassificationLevel.CONFIDENTIAL, category: ClassificationCategory.PERSONAL, type: 'email', confidence: 0.9 },
      { pattern: /phone|mobile|telephone/i, level: ClassificationLevel.CONFIDENTIAL, category: ClassificationCategory.PERSONAL, type: 'phone', confidence: 0.85 },
      { pattern: /address|street|city|state|zip|postal/i, level: ClassificationLevel.CONFIDENTIAL, category: ClassificationCategory.PERSONAL, type: 'address', confidence: 0.8 },
      { pattern: /name|first.name|last.name|full.name/i, level: ClassificationLevel.CONFIDENTIAL, category: ClassificationCategory.PERSONAL, type: 'name', confidence: 0.8 },
      { pattern: /dob|date.of.birth|birth.date/i, level: ClassificationLevel.CONFIDENTIAL, category: ClassificationCategory.PERSONAL, type: 'dob', confidence: 0.85 },
      { pattern: /medical|health|diagnosis|treatment|prescription/i, level: ClassificationLevel.RESTRICTED, category: ClassificationCategory.HEALTH, type: 'phi', confidence: 0.9 },
      { pattern: /salary|income|compensation|payroll/i, level: ClassificationLevel.RESTRICTED, category: ClassificationCategory.FINANCIAL, type: 'financial', confidence: 0.9 },
      { pattern: /account.number|routing.number|iban|swift/i, level: ClassificationLevel.RESTRICTED, category: ClassificationCategory.FINANCIAL, type: 'bank_account', confidence: 0.95 },
    ];

    for (const fieldPattern of sensitiveFieldPatterns) {
      if (fieldPattern.pattern.test(fieldNameLower)) {
        matchedRules.push({
          fieldPattern: fieldName,
          valuePattern: 'field_name_match',
          classificationLevel: fieldPattern.level,
          classificationCategory: fieldPattern.category,
          confidence: fieldPattern.confidence,
        });

        if (fieldPattern.level > suggestedLevel) {
          suggestedLevel = fieldPattern.level;
        }
        suggestedCategory = fieldPattern.category;

        switch (fieldPattern.type) {
          case 'credential': containsCredentials = true; break;
          case 'ssn': piiTypes.push('ssn'); containsPii = true; break;
          case 'credit_card': piiTypes.push('credit_card'); containsPii = true; containsPci = true; break;
          case 'email': piiTypes.push('email'); containsPii = true; break;
          case 'phone': piiTypes.push('phone'); containsPii = true; break;
          case 'address': piiTypes.push('address'); containsPii = true; break;
          case 'name': piiTypes.push('name'); containsPii = true; break;
          case 'dob': piiTypes.push('dob'); containsPii = true; break;
          case 'phi': containsPhi = true; break;
          case 'financial': containsPii = true; break;
          case 'bank_account': piiTypes.push('bank_account'); containsPii = true; break;
        }
      }
    }

    // Sample value analysis
    for (const sample of samples.slice(0, 100)) {
      const strValue = String(sample);

      // Check PII patterns
      for (const piiPattern of this.piiPatterns) {
        if (piiPattern.pattern.test(strValue)) {
          containsPii = true;
          if (!piiTypes.includes(piiPattern.type)) {
            piiTypes.push(piiPattern.type);
          }

          matchedRules.push({
            fieldPattern: fieldName || 'unknown',
            valuePattern: piiPattern.pattern.source,
            classificationLevel: piiPattern.level,
            classificationCategory: piiPattern.category,
            confidence: 0.8,
          });

          if (piiPattern.level > suggestedLevel) {
            suggestedLevel = piiPattern.level;
          }
          suggestedCategory = piiPattern.category;

          if (piiPattern.type === 'credit_card') containsPci = true;
        }
      }

      // Check PHI patterns
      for (const phiPattern of this.phiPatterns) {
        if (phiPattern.pattern.test(strValue)) {
          containsPhi = true;
          if (!piiTypes.includes(phiPattern.type)) {
            piiTypes.push(phiPattern.type);
          }
          matchedRules.push({
            fieldPattern: fieldName || 'unknown',
            valuePattern: phiPattern.pattern.source,
            classificationLevel: phiPattern.level,
            classificationCategory: phiPattern.category,
            confidence: 0.85,
          });

          if (phiPattern.level > suggestedLevel) {
            suggestedLevel = phiPattern.level;
          }
          suggestedCategory = phiPattern.category;
        }
      }
    }

    // Data type analysis
    if (dataType) {
      const dataTypeLower = dataType.toLowerCase();
      if (dataTypeLower.includes('password') || dataTypeLower.includes('secret') || dataTypeLower.includes('token')) {
        containsCredentials = true;
        suggestedLevel = ClassificationLevel.RESTRICTED;
        suggestedCategory = ClassificationCategory.SYSTEM;
      }
    }

    // Calculate confidence based on matches
    const confidence = Math.min(1.0, matchedRules.length * 0.15 + 0.3);

    return {
      suggestedLevel,
      suggestedCategory,
      containsPii,
      containsPhi,
      containsPci,
      containsCredentials,
      piiTypes,
      matchedRules,
      confidence,
    };
  }

  private async updateClassificationFromSamples(classification: DataClassification, samples: any[]): Promise<ClassificationResult> {
    const analysis = this.analyzeSamples(samples, classification.field_name, classification.data_type);

    // Update classification if higher sensitivity detected
    if (analysis.suggestedLevel > classification.level) {
      classification.level = analysis.suggestedLevel;
      classification.category = analysis.suggestedCategory;
    }

    classification.contains_pii = classification.contains_pii || analysis.containsPii;
    classification.contains_phi = classification.contains_phi || analysis.containsPhi;
    classification.contains_pci = classification.contains_pci || analysis.containsPci;
    classification.contains_credentials = classification.contains_credentials || analysis.containsCredentials;
    classification.pii_type = [...new Set([...(classification.pii_type?.split(', ') || []), ...analysis.piiTypes])].join(', ') || null;
    classification.risk_score = this.calculateRiskScore(analysis);
    classification.business_criticality = this.determineBusinessCriticality(analysis);
    classification.encryption_required = classification.encryption_required || analysis.suggestedLevel === ClassificationLevel.RESTRICTED || analysis.suggestedLevel === ClassificationLevel.TOP_SECRET;
    classification.masking_required = classification.masking_required || analysis.suggestedLevel === ClassificationLevel.CONFIDENTIAL || analysis.suggestedLevel === ClassificationLevel.RESTRICTED;
    classification.auto_classification_rules = analysis.matchedRules.map(rule => ({
      field_pattern: rule.fieldPattern,
      value_pattern: rule.valuePattern,
      confidence: rule.confidence,
    }));
    classification.metadata = {
      ...classification.metadata,
      last_sample_analysis: analysis,
      last_analyzed_at: new Date(),
    };

    const saved = await this.classificationRepo.save(classification);

    return {
      classification: saved,
      confidence: analysis.confidence,
      matchedRules: analysis.matchedRules.map(r => `${r.fieldPattern}:${r.valuePattern}`),
      suggestedLevel: analysis.suggestedLevel,
      suggestedCategory: analysis.suggestedCategory,
    };
  }

  private calculateRiskScore(analysis: any): number {
    let score = 0;
    if (analysis.containsPii) score += 30;
    if (analysis.containsPhi) score += 40;
    if (analysis.containsPci) score += 35;
    if (analysis.containsCredentials) score += 50;
    if (analysis.suggestedLevel === ClassificationLevel.RESTRICTED) score += 20;
    if (analysis.suggestedLevel === ClassificationLevel.TOP_SECRET) score += 40;
    return Math.min(100, score);
  }

  private determineBusinessCriticality(analysis: any): string {
    if (analysis.suggestedLevel === ClassificationLevel.TOP_SECRET || analysis.containsCredentials) return 'critical';
    if (analysis.suggestedLevel === ClassificationLevel.RESTRICTED || analysis.containsPhi || analysis.containsPci) return 'high';
    if (analysis.suggestedLevel === ClassificationLevel.CONFIDENTIAL || analysis.containsPii) return 'medium';
    return 'low';
  }

  async getClassifications(organizationId: string, filters?: {
    level?: ClassificationLevel;
    category?: ClassificationCategory;
    systemName?: string;
    entityName?: string;
    containsPii?: boolean;
    isActive?: boolean;
  }): Promise<DataClassification[]> {
    const query = this.classificationRepo.createQueryBuilder('classification')
      .where('classification.organization_id = :orgId', { orgId: organizationId })
      .leftJoinAndSelect('classification.data_owner', 'data_owner')
      .leftJoinAndSelect('classification.data_steward', 'data_steward')
      .leftJoinAndSelect('classification.classified_by', 'classified_by');

    if (filters?.level) query.andWhere('classification.level = :level', { level: filters.level });
    if (filters?.category) query.andWhere('classification.category = :category', { category: filters.category });
    if (filters?.systemName) query.andWhere('classification.system_name = :systemName', { systemName: filters.systemName });
    if (filters?.entityName) query.andWhere('classification.entity_name = :entityName', { entityName: filters.entityName });
    if (filters?.containsPii !== undefined) query.andWhere('classification.contains_pii = :containsPii', { containsPii: filters.containsPii });
    if (filters?.isActive !== undefined) query.andWhere('classification.is_active = :isActive', { isActive: filters.isActive });

    return query.orderBy('classification.risk_score', 'DESC').getMany();
  }

  async getClassification(id: string): Promise<DataClassification | null> {
    return this.classificationRepo.findOne({
      where: { id },
      relations: ['data_owner', 'data_steward', 'classified_by', 'reviewed_by'],
    });
  }

  async updateClassification(id: string, data: Partial<DataClassification>): Promise<DataClassification | null> {
    await this.classificationRepo.update(id, data);
    return this.classificationRepo.findOne({ where: { id } });
  }

  async bulkClassify(data: Array<{
    organizationId: string;
    systemName: string;
    entityName: string;
    fieldName?: string;
    dataType?: string;
    sampleValues: any[];
  }>): Promise<ClassificationResult[]> {
    const results: ClassificationResult[] = [];
    for (const item of data) {
      try {
        const result = await this.classifyData(item);
        results.push(result);
      } catch (error) {
        this.logger.error(`Failed to classify ${item.systemName}.${item.entityName}: ${error.message}`);
        results.push({
          classification: null as any,
          confidence: 0,
          matchedRules: [],
          suggestedLevel: ClassificationLevel.INTERNAL,
          suggestedCategory: ClassificationCategory.OPERATIONAL,
        });
      }
    }
    return results;
  }

  async getClassificationStats(organizationId: string): Promise<{
    total: number;
    byLevel: Record<ClassificationLevel, number>;
    byCategory: Record<ClassificationCategory, number>;
    piiCount: number;
    phiCount: number;
    pciCount: number;
    credentialCount: number;
    avgRiskScore: number;
    highRiskCount: number;
  }> {
    const classifications = await this.classificationRepo.find({
      where: { organization_id: organizationId, is_active: true },
    });

    const stats = {
      total: classifications.length,
      byLevel: {} as Record<ClassificationLevel, number>,
      byCategory: {} as Record<ClassificationCategory, number>,
      piiCount: 0,
      phiCount: 0,
      pciCount: 0,
      credentialCount: 0,
      avgRiskScore: 0,
      highRiskCount: 0,
    };

    let totalRiskScore = 0;
    for (const c of classifications) {
      stats.byLevel[c.level] = (stats.byLevel[c.level] || 0) + 1;
      stats.byCategory[c.category] = (stats.byCategory[c.category] || 0) + 1;
      if (c.contains_pii) stats.piiCount++;
      if (c.contains_phi) stats.phiCount++;
      if (c.contains_pci) stats.pciCount++;
      if (c.contains_credentials) stats.credentialCount++;
      totalRiskScore += Number(c.risk_score);
      if (Number(c.risk_score) > 70) stats.highRiskCount++;
    }

    stats.avgRiskScore = classifications.length > 0 ? totalRiskScore / classifications.length : 0;

    return stats;
  }

  async generateClassificationReport(organizationId: string): Promise<string> {
    const stats = await this.getClassificationStats(organizationId);
    const classifications = await this.classificationRepo.find({
      where: { organization_id: organizationId, is_active: true },
      order: { risk_score: 'DESC' },
    });

    let report = `# Data Classification Report\n\n`;
    report += `**Organization:** ${organizationId}\n`;
    report += `**Generated:** ${new Date().toISOString()}\n\n`;

    report += `## Summary\n\n`;
    report += `- Total Classifications: ${stats.total}\n`;
    report += `- PII Fields: ${stats.piiCount}\n`;
    report += `- PHI Fields: ${stats.phiCount}\n`;
    report += `- PCI Fields: ${stats.pciCount}\n`;
    report += `- Credential Fields: ${stats.credentialCount}\n`;
    report += `- High Risk Fields: ${stats.highRiskCount}\n`;
    report += `- Average Risk Score: ${stats.avgRiskScore.toFixed(1)}\n\n`;

    report += `## By Level\n\n`;
    for (const [level, count] of Object.entries(stats.byLevel)) {
      report += `- ${level}: ${count}\n`;
    }
    report += `\n`;

    report += `## By Category\n\n`;
    for (const [category, count] of Object.entries(stats.byCategory)) {
      report += `- ${category}: ${count}\n`;
    }
    report += `\n`;

    report += `## High Risk Fields (Risk Score > 70)\n\n`;
    const highRisk = classifications.filter(c => Number(c.risk_score) > 70);
    for (const c of highRisk.slice(0, 20)) {
      report += `- ${c.system_name}.${c.entity_name}${c.field_name ? `.${c.field_name}` : ''} (${c.level}, ${c.category}, Score: ${c.risk_score})\n`;
    }

    return report;
  }
}
