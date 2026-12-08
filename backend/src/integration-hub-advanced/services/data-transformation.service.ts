import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

import { TransformationTemplate } from '../entities/transformation-template.entity';
import { DataMapping } from '../entities/data-mapping.entity';

interface TransformationContext {
  tenantId: string;
  integrationId: string;
  sourceData: any;
  mapping?: DataMapping;
  template?: TransformationTemplate;
  metadata?: Record<string, any>;
}

interface TransformationResult {
  success: boolean;
  data: any;
  errors: TransformationError[];
  warnings: TransformationWarning[];
  metadata: Record<string, any>;
}

interface TransformationError {
  field: string;
  message: string;
  code: string;
  severity: 'error' | 'warning';
  sourceValue: any;
}

interface TransformationWarning {
  field: string;
  message: string;
  code: string;
  sourceValue: any;
}

/** Shape of a single entry inside a DataMapping.fieldMappings payload. */
interface FieldMappingConfig {
  sourcePath: string;
  required?: boolean;
  defaultValue?: any;
  transformations?: any;
  validation?: {
    type?: string;
    minLength?: number;
    maxLength?: number;
    min?: number;
    max?: number;
    pattern?: string;
    enum?: any[];
    severity?: 'error' | 'warning';
    message?: string;
  };
}

@Injectable()
export class DataTransformationService {
  private readonly logger = new Logger(DataTransformationService.name);
  private readonly builtInTransformers: Map<string, (value: any, params: any) => any> = new Map();

  constructor(
    @InjectRepository(TransformationTemplate)
    private readonly templateRepo: Repository<TransformationTemplate>,
    @InjectRepository(DataMapping)
    private readonly mappingRepo: Repository<DataMapping>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    @InjectQueue('data-transformation')
    private readonly transformQueue: Queue,
  ) {
    this.registerBuiltInTransformers();
  }

  private registerBuiltInTransformers(): void {
    this.builtInTransformers.set('uppercase', (v: string) => v?.toUpperCase?.() ?? v);
    this.builtInTransformers.set('lowercase', (v: string) => v?.toLowerCase?.() ?? v);
    this.builtInTransformers.set('trim', (v: string) => v?.trim?.() ?? v);
    this.builtInTransformers.set('toNumber', (v: any) => Number(v));
    this.builtInTransformers.set('toString', (v: any) => String(v));
    this.builtInTransformers.set('toBoolean', (v: any) => Boolean(v));
    this.builtInTransformers.set('toDate', (v: any) => new Date(v));
    this.builtInTransformers.set('formatDate', (v: any, params: any) => this.formatDate(v, params.format));
    this.builtInTransformers.set('concat', (v: any, params: any) => `${params.prefix || ''}${v}${params.suffix || ''}`);
    this.builtInTransformers.set('replace', (v: string, params: any) => v?.replace(new RegExp(params.find, 'g'), params.replace) ?? v);
    this.builtInTransformers.set('substring', (v: string, params: any) => v?.substring(params.start, params.end) ?? v);
    this.builtInTransformers.set('split', (v: string, params: any) => v?.split(params.delimiter) ?? []);
    this.builtInTransformers.set('join', (v: any[], params: any) => v?.join(params.delimiter) ?? '');
    this.builtInTransformers.set('map', (v: any[], params: any) => v?.map(item => this.applyTransformation(item, params.mapping)) ?? []);
    this.builtInTransformers.set('filter', (v: any[], params: any) => v?.filter(item => this.evaluateCondition(item, params.condition)) ?? []);
    this.builtInTransformers.set('reduce', (v: any[], params: any) => v?.reduce((acc, item) => this.applyReducer(acc, item, params), params.initial) ?? params.initial);
    this.builtInTransformers.set('lookup', (v: any, params: any) => params.lookupTable[v] ?? params.default);
    this.builtInTransformers.set('default', (v: any, params: any) => v ?? params.value);
    this.builtInTransformers.set('coalesce', (v: any, params: any) => {
      for (const field of params.fields) {
        if (field in v && v[field] != null) return v[field];
      }
      return params.default;
    });
    this.builtInTransformers.set('math', (v: number, params: any) => {
      switch (params.operation) {
        case 'add': return v + (params.value || 0);
        case 'subtract': return v - (params.value || 0);
        case 'multiply': return v * (params.value || 1);
        case 'divide': return v / (params.value || 1);
        case 'modulo': return v % (params.value || 1);
        case 'power': return Math.pow(v, params.value || 1);
        case 'round': return Math.round(v * Math.pow(10, params.decimals || 0)) / Math.pow(10, params.decimals || 0);
        case 'floor': return Math.floor(v);
        case 'ceil': return Math.ceil(v);
        case 'abs': return Math.abs(v);
        default: return v;
      }
    });
    this.builtInTransformers.set('conditional', (v: any, params: any) => {
      if (this.evaluateCondition(v, params.condition)) {
        return params.then;
      }
      return params.else;
    });
    this.builtInTransformers.set('hash', (v: string, params: any) => {
      const crypto = require('crypto');
      return crypto.createHash(params.algorithm || 'sha256').update(v).digest('hex');
    });
    this.builtInTransformers.set('encrypt', (v: string, params: any) => this.encryptValue(v, params));
    this.builtInTransformers.set('decrypt', (v: string, params: any) => this.decryptValue(v, params));
    this.builtInTransformers.set('mask', (v: string, params: any) => this.maskValue(v, params));
    this.builtInTransformers.set('uuid', () => crypto.randomUUID());
    this.builtInTransformers.set('timestamp', () => new Date().toISOString());
    this.builtInTransformers.set('now', () => new Date());
    this.builtInTransformers.set('jsonParse', (v: string) => JSON.parse(v));
    this.builtInTransformers.set('jsonStringify', (v: any) => JSON.stringify(v));
    this.builtInTransformers.set('xmlToJson', (v: string) => this.xmlToJson(v));
    this.builtInTransformers.set('csvToJson', (v: string, params: any) => this.csvToJson(v, params));
    this.builtInTransformers.set('flatten', (v: any) => this.flattenObject(v));
    this.builtInTransformers.set('unnest', (v: any, params: any) => this.unnestArray(v, params.path));
  }

  async transform(context: TransformationContext): Promise<TransformationResult> {
    const errors: TransformationError[] = [];
    const warnings: TransformationWarning[] = [];
    let data = context.sourceData;

    try {
      if (context.mapping) {
        data = await this.applyMapping(data, context.mapping, context, errors, warnings);
      }

      if (context.template) {
        data = await this.applyTemplate(data, context.template, context, errors, warnings);
      }

      if (context.mapping?.transformations) {
        data = await this.applyTransformations(data, context.mapping.transformations, context, errors, warnings);
      }

      return {
        success: errors.filter(e => e.severity === 'error').length === 0,
        data,
        errors,
        warnings,
        metadata: {
          transformedAt: new Date(),
          sourceFields: Object.keys(context.sourceData || {}),
          targetFields: Object.keys(data || {}),
          errorCount: errors.filter(e => e.severity === 'error').length,
          warningCount: warnings.length,
        },
      };
    } catch (error) {
      this.logger.error('Transformation failed:', error);
      return {
        success: false,
        data: null,
        errors: [{ field: 'root', message: error.message, code: 'TRANSFORMATION_ERROR', severity: 'error', sourceValue: null }],
        warnings: [],
        metadata: { error: error.message },
      };
    }
  }

  private async applyMapping(data: any, mapping: DataMapping, context: TransformationContext, errors: TransformationError[], warnings: TransformationWarning[]): Promise<any> {
    const result: any = {};

    const fieldMappings: Record<string, FieldMappingConfig> =
      mapping.fieldMappings || {};

    for (const [targetField, mappingConfig] of Object.entries(fieldMappings)) {
      try {
        const sourceValue = this.extractValue(data, mappingConfig.sourcePath);
        
        if (sourceValue === undefined || sourceValue === null) {
          if (mappingConfig.required) {
            errors.push({
              field: targetField,
              message: `Required field ${mappingConfig.sourcePath} not found`,
              code: 'REQUIRED_FIELD_MISSING',
              severity: 'error',
              sourceValue,
            });
          } else if (mappingConfig.defaultValue !== undefined) {
            result[targetField] = mappingConfig.defaultValue;
          }
          continue;
        }

        let transformedValue = sourceValue;
        if (mappingConfig.transformations) {
          const transformResult = await this.applyTransformations(
            { [targetField]: sourceValue },
            mappingConfig.transformations,
            context,
            errors,
            warnings,
          );
          transformedValue = transformResult[targetField];
        }

        if (mappingConfig.validation) {
          const validation = this.validateValue(transformedValue, mappingConfig.validation);
          if (!validation.valid) {
            errors.push({
              field: targetField,
              message: validation.message,
              code: 'VALIDATION_FAILED',
              severity: mappingConfig.validation.severity || 'error',
              sourceValue: transformedValue,
            });
          }
        }

        result[targetField] = transformedValue;
      } catch (error) {
        errors.push({
          field: targetField,
          message: error.message,
          code: 'MAPPING_ERROR',
          severity: 'error',
          sourceValue: data,
        });
      }
    }

    return result;
  }

  private async applyTemplate(data: any, template: TransformationTemplate, context: TransformationContext, errors: TransformationError[], warnings: TransformationWarning[]): Promise<any> {
    if (!template.transformation) return data;

    return this.applyTransformations(data, template.transformation, context, errors, warnings);
  }

  private async applyTransformations(data: any, transformations: any, context: TransformationContext, errors: TransformationError[], warnings: TransformationWarning[]): Promise<any> {
    if (Array.isArray(transformations)) {
      let result = data;
      for (const transform of transformations) {
        result = await this.applySingleTransformation(result, transform, context, errors, warnings);
      }
      return result;
    }

    return this.applySingleTransformation(data, transformations, context, errors, warnings);
  }

  private async applySingleTransformation(data: any, transform: any, context: TransformationContext, errors: TransformationError[], warnings: TransformationWarning[]): Promise<any> {
    const { type, params, field, targetField } = transform;
    const transformer = this.builtInTransformers.get(type);

    if (!transformer) {
      warnings.push({
        field: field || 'unknown',
        message: `Unknown transformer: ${type}`,
        code: 'UNKNOWN_TRANSFORMER',
        sourceValue: data,
      });
      return data;
    }

    try {
      const sourceValue = field ? this.extractValue(data, field) : data;
      const result = transformer(sourceValue, params || {});

      if (targetField && field !== targetField) {
        const newData = { ...data };
        this.setValue(newData, targetField, result);
        if (field) this.deleteValue(newData, field);
        return newData;
      }

      if (field) {
        const newData = { ...data };
        this.setValue(newData, field, result);
        return newData;
      }

      return result;
    } catch (error) {
      errors.push({
        field: field || 'root',
        message: `Transformation failed: ${error.message}`,
        code: 'TRANSFORMER_ERROR',
        severity: 'error',
        sourceValue: data,
      });
      return data;
    }
  }

  private extractValue(obj: any, path: string): any {
    if (!path) return obj;
    return path.split('.').reduce((o, k) => o?.[k], obj);
  }

  private setValue(obj: any, path: string, value: any): void {
    const keys = path.split('.');
    const lastKey = keys.pop()!;
    const target = keys.reduce((o, k) => {
      if (!(k in o)) o[k] = {};
      return o[k];
    }, obj);
    target[lastKey] = value;
  }

  private deleteValue(obj: any, path: string): void {
    const keys = path.split('.');
    const lastKey = keys.pop()!;
    const target = keys.reduce((o, k) => o?.[k], obj);
    if (target) delete target[lastKey];
  }

  private evaluateCondition(data: any, condition: any): boolean {
    const { field, operator, value } = condition;
    const fieldValue = field ? this.extractValue(data, field) : data;

    switch (operator) {
      case 'equals': return fieldValue === value;
      case 'notEquals': return fieldValue !== value;
      case 'contains': return String(fieldValue).includes(String(value));
      case 'startsWith': return String(fieldValue).startsWith(String(value));
      case 'endsWith': return String(fieldValue).endsWith(String(value));
      case 'greaterThan': return fieldValue > value;
      case 'lessThan': return fieldValue < value;
      case 'greaterThanOrEqual': return fieldValue >= value;
      case 'lessThanOrEqual': return fieldValue <= value;
      case 'in': return Array.isArray(value) && value.includes(fieldValue);
      case 'notIn': return Array.isArray(value) && !value.includes(fieldValue);
      case 'isNull': return fieldValue == null;
      case 'isNotNull': return fieldValue != null;
      case 'regex': return new RegExp(value).test(String(fieldValue));
      default: return true;
    }
  }

  private applyReducer(acc: any, item: any, params: any): any {
    const { operation, field } = params;
    const value = field ? this.extractValue(item, field) : item;

    switch (operation) {
      case 'sum': return acc + (Number(value) || 0);
      case 'count': return acc + 1;
      case 'avg': return { sum: (acc.sum || 0) + (Number(value) || 0), count: (acc.count || 0) + 1 };
      case 'min': return Math.min(acc, Number(value) || 0);
      case 'max': return Math.max(acc, Number(value) || 0);
      case 'concat': return `${acc}${value}`;
      default: return acc;
    }
  }

  private applyTransformation(item: any, mapping: any): any {
    if (typeof mapping === 'function') return mapping(item);
    if (typeof mapping === 'object') {
      const result: any = {};
      for (const [key, transform] of Object.entries(mapping)) {
        result[key] = this.applyTransformation(item, transform);
      }
      return result;
    }
    return item;
  }

  private validateValue(value: any, validation: any): { valid: boolean; message: string } {
    if (validation.type && typeof value !== validation.type) {
      return { valid: false, message: `Expected type ${validation.type}, got ${typeof value}` };
    }
    if (validation.minLength && String(value).length < validation.minLength) {
      return { valid: false, message: `Length must be at least ${validation.minLength}` };
    }
    if (validation.maxLength && String(value).length > validation.maxLength) {
      return { valid: false, message: `Length must be at most ${validation.maxLength}` };
    }
    if (validation.min !== undefined && Number(value) < validation.min) {
      return { valid: false, message: `Value must be at least ${validation.min}` };
    }
    if (validation.max !== undefined && Number(value) > validation.max) {
      return { valid: false, message: `Value must be at most ${validation.max}` };
    }
    if (validation.pattern && !new RegExp(validation.pattern).test(String(value))) {
      return { valid: false, message: `Value does not match pattern ${validation.pattern}` };
    }
    if (validation.enum && !validation.enum.includes(value)) {
      return { valid: false, message: `Value must be one of: ${validation.enum.join(', ')}` };
    }
    if (validation.custom && !validation.custom(value)) {
      return { valid: false, message: validation.message || 'Custom validation failed' };
    }
    return { valid: true, message: '' };
  }

  private formatDate(value: any, format: string): string {
    const date = new Date(value);
    if (isNaN(date.getTime())) return String(value);

    const tokens: Record<string, string> = {
      YYYY: date.getFullYear().toString(),
      MM: String(date.getMonth() + 1).padStart(2, '0'),
      DD: String(date.getDate()).padStart(2, '0'),
      HH: String(date.getHours()).padStart(2, '0'),
      mm: String(date.getMinutes()).padStart(2, '0'),
      ss: String(date.getSeconds()).padStart(2, '0'),
      SSS: String(date.getMilliseconds()).padStart(3, '0'),
    };

    return format.replace(/YYYY|MM|DD|HH|mm|ss|SSS/g, match => tokens[match] || match);
  }

  private encryptValue(value: string, params: any): string {
    return `enc:${Buffer.from(value).toString('base64')}`;
  }

  private decryptValue(value: string, params: any): string {
    if (value.startsWith('enc:')) {
      return Buffer.from(value.slice(4), 'base64').toString();
    }
    return value;
  }

  private maskValue(value: string, params: any): string {
    const { showStart = 0, showEnd = 0, maskChar = '*' } = params;
    if (value.length <= showStart + showEnd) return maskChar.repeat(value.length);
    return value.slice(0, showStart) + maskChar.repeat(value.length - showStart - showEnd) + value.slice(-showEnd);
  }

  private xmlToJson(xml: string): any {
    try {
      const parseString = require('xml2js').parseString;
      return new Promise((resolve, reject) => {
        parseString(xml, { explicitArray: false }, (err: any, result: any) => {
          if (err) reject(err);
          else resolve(result);
        });
      });
    } catch {
      return { _xml: xml };
    }
  }

  private csvToJson(csv: string, params: any): any[] {
    const lines = csv.trim().split('\n');
    const headers = lines[0].split(params.delimiter || ',').map(h => h.trim());
    return lines.slice(1).map(line => {
      const values = line.split(params.delimiter || ',').map(v => v.trim());
      return headers.reduce((obj, h, i) => ({ ...obj, [h]: values[i] }), {});
    });
  }

  private flattenObject(obj: any, prefix = ''): any {
    return Object.keys(obj).reduce((acc, key) => {
      const newKey = prefix ? `${prefix}.${key}` : key;
      if (typeof obj[key] === 'object' && obj[key] !== null && !Array.isArray(obj[key])) {
        return { ...acc, ...this.flattenObject(obj[key], newKey) };
      }
      return { ...acc, [newKey]: obj[key] };
    }, {});
  }

  private unnestArray(data: any, path: string): any[] {
    const array = this.extractValue(data, path);
    if (!Array.isArray(array)) return [];

    const parent = this.extractValue(data, path.split('.').slice(0, -1).join('.'));
    return array.map(item => ({ ...parent, ...item }));
  }

  async createTemplate(template: Partial<TransformationTemplate>): Promise<TransformationTemplate> {
    const entity = this.templateRepo.create(template);
    return this.templateRepo.save(entity);
  }

  async getTemplate(templateId: string): Promise<TransformationTemplate | null> {
    return this.templateRepo.findOne({ where: { templateId } });
  }

  async getTemplates(filters: { category?: string; connectorId?: string } = {}): Promise<TransformationTemplate[]> {
    const query = this.templateRepo.createQueryBuilder('t').where('t.isActive = true');
    if (filters.category) query.andWhere('t.category = :category', { category: filters.category });
    if (filters.connectorId) query.andWhere('t.connectorId = :connectorId', { connectorId: filters.connectorId });
    return query.getMany();
  }

  async createMapping(mapping: Partial<DataMapping>): Promise<DataMapping> {
    const entity = this.mappingRepo.create({ ...mapping, version: 1 });
    return this.mappingRepo.save(entity);
  }

  async getMapping(mappingId: string): Promise<DataMapping | null> {
    return this.mappingRepo.findOne({ where: { mappingId } });
  }

  async getMappings(integrationId: string): Promise<DataMapping[]> {
    return this.mappingRepo.find({ where: { integrationId, isActive: true } });
  }

  async updateMapping(mappingId: string, updates: Partial<DataMapping>): Promise<DataMapping> {
    const mapping = await this.mappingRepo.findOne({ where: { mappingId } });
    if (!mapping) throw new Error(`Mapping ${mappingId} not found`);
    
    Object.assign(mapping, { ...updates, version: mapping.version + 1 });
    return this.mappingRepo.save(mapping);
  }

  async queueBatchTransform(jobId: string, items: any[], mappingId: string): Promise<void> {
    await this.transformQueue.add('batch-transform', { jobId, items, mappingId }, { attempts: 3 });
  }
}