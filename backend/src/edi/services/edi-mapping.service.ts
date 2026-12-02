import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EdiMapping, EdiMappingStatus } from '../entities/edi-mapping.entity';

export type ApplyMappingInput = {
  ediData: Record<string, any>;
  mapping: EdiMapping;
  direction: 'INBOUND' | 'OUTBOUND';
};

export type ApplyMappingResult = {
  mapped: Record<string, any>;
  unmapped: Array<{ edi_segment: string; entity_field: string }>;
  errors: Array<{ field: string; message: string }>;
};

@Injectable()
export class EdiMappingService {
  private readonly logger = new Logger(EdiMappingService.name);

  constructor(
    @InjectRepository(EdiMapping)
    private readonly mappingRepo: Repository<EdiMapping>,
  ) {}

  async getDefaultMapping(
    orgId: string,
    transactionType: string,
    direction: 'INBOUND' | 'OUTBOUND',
  ): Promise<EdiMapping | null> {
    return this.mappingRepo.findOne({
      where: {
        organizationId: orgId,
        transactionType,
        direction: direction.toLowerCase() as 'inbound' | 'outbound',
        status: EdiMappingStatus.ACTIVE,
      },
      order: { updatedAt: 'DESC' },
    });
  }

  async applyMapping(input: ApplyMappingInput): Promise<ApplyMappingResult> {
    const { ediData, mapping } = input;
    const mapped: Record<string, any> = {};
    const unmapped: Array<{ edi_segment: string; entity_field: string }> = [];
    const errors: Array<{ field: string; message: string }> = [];

    const segmentMappings = (mapping as any).segment_mappings || [];
    const lookupTables = (mapping as any).lookup_tables || {};

    for (const sm of segmentMappings) {
      const { edi_segment, entity_field, transform, default_value, required } = sm;
      const sourceValue = this.lookupSegmentValue(ediData, edi_segment);

      if (sourceValue === undefined && sourceValue === null) {
        if (required) {
          errors.push({ field: entity_field, message: `Required EDI segment ${edi_segment} not found` });
          unmapped.push({ edi_segment, entity_field });
        }
        if (default_value !== undefined) {
          mapped[entity_field] = default_value;
        }
        continue;
      }

      let mappedValue = sourceValue;
      if (transform) {
        try {
          mappedValue = this.applyTransform(transform, sourceValue, lookupTables);
        } catch (error) {
          errors.push({ field: entity_field, message: `Transform failed: ${(error as Error).message}` });
          continue;
        }
      }

      mapped[entity_field] = mappedValue;
    }

    // Apply flat field mappings
    for (const fm of mapping.fieldMappings || []) {
      if (ediData[fm.sourceField] !== undefined) {
        mapped[fm.targetField] = ediData[fm.sourceField];
      } else if (fm.defaultValue !== undefined) {
        mapped[fm.targetField] = fm.defaultValue;
      } else {
        unmapped.push({ edi_segment: fm.sourceField, entity_field: fm.targetField });
      }
    }

    return { mapped, unmapped, errors };
  }

  async createSkeletonMapping(
    orgId: string,
    actorId: string,
    transactionType: string,
    direction: 'INBOUND' | 'OUTBOUND',
    standard: 'X12' | 'EDIFACT' | 'TRADACOMS',
  ): Promise<EdiMapping> {
    const segmentMappings = this.defaultSegmentMappings(transactionType, direction, standard);
    const mapping = this.mappingRepo.create({
      organizationId: orgId,
      mappingName: `Auto ${transactionType} ${direction}`,
      transactionType,
      direction: direction.toLowerCase() as 'inbound' | 'outbound',
      sourceProtocol: standard,
      status: EdiMappingStatus.DRAFT,
      description: `Auto-generated skeleton mapping for ${standard} ${transactionType} (${direction})`,
      fieldMappings: segmentMappings.map((sm: any) => ({
        sourceField: sm.edi_segment,
        targetField: sm.entity_field,
        transform: sm.transform,
        defaultValue: sm.default_value,
        required: Boolean(sm.required),
      })),
      createdBy: actorId,
    });
    const saved = await this.mappingRepo.save(mapping);

    this.logger.log(`Created skeleton mapping ${saved.id} for ${transactionType} ${direction}`);
    return saved;
  }

  async incrementUsage(orgId: string, mappingId: string) {
    await this.mappingRepo.increment({ id: mappingId, organizationId: orgId }, 'usage_count', 1);
  }

  // ------------------------------------------------------------------
  // Helpers
  // ------------------------------------------------------------------

  private lookupSegmentValue(
    ediData: Record<string, any>,
    ediSegment: string,
  ): any {
    // Support dot notation like "PO1.0.quantity" or simple "BEG.3"
    if (ediData[ediSegment] !== undefined) return ediData[ediSegment];

    const parts = ediSegment.split('.');
    let current: any = ediData;
    for (const part of parts) {
      if (current == null) return undefined;
      const idx = Number(part);
      if (Array.isArray(current)) {
        current = current[idx];
      } else if (typeof current === 'object') {
        current = current[part];
      } else {
        return undefined;
      }
    }
    return current;
  }

  private applyTransform(
    transform: string,
    value: any,
    lookupTables: Record<string, Array<{ key: string; value: string }>> | undefined,
  ): any {
    const trimmed = transform.trim();

    if (trimmed.startsWith('lookup:')) {
      const tableName = trimmed.slice(7).trim();
      const table = lookupTables?.[tableName];
      if (!table) throw new Error(`Lookup table ${tableName} not found`);
      const entry = table.find((e) => e.key === String(value));
      return entry ? entry.value : value;
    }

    if (trimmed === 'upper') return String(value).toUpperCase();
    if (trimmed === 'lower') return String(value).toLowerCase();
    if (trimmed === 'trim') return String(value).trim();
    if (trimmed.startsWith('prefix:')) return trimmed.slice(7) + String(value);
    if (trimmed.startsWith('suffix:')) return String(value) + trimmed.slice(7);
    if (trimmed === 'number') return Number(value);
    if (trimmed === 'boolean') return value === '1' || value === 'true' || value === true;

    return value;
  }

  private defaultSegmentMappings(
    transactionType: string,
    direction: 'INBOUND' | 'OUTBOUND',
    standard: 'X12' | 'EDIFACT' | 'TRADACOMS',
  ): Array<{
    edi_segment: string;
    entity_field: string;
    transform?: string;
    default_value?: any;
    required: boolean;
  }> {
    const base: Array<{
      edi_segment: string;
      entity_field: string;
      transform?: string;
      default_value?: any;
      required: boolean;
    }> = [];

    if (standard === 'X12') {
      if (transactionType === '850') {
        base.push(
          { edi_segment: 'BEG.3', entity_field: 'po_number', required: true },
          { edi_segment: 'BEG.5', entity_field: 'order_date', required: true },
          { edi_segment: 'PO1', entity_field: 'line_items', required: true },
          { edi_segment: 'N1', entity_field: 'parties', required: false },
        );
      } else if (transactionType === '810') {
        base.push(
          { edi_segment: 'BIG.1', entity_field: 'invoice_date', required: true },
          { edi_segment: 'BIG.2', entity_field: 'invoice_number', required: true },
          { edi_segment: 'PO1', entity_field: 'line_items', required: true },
        );
      } else if (transactionType === '856') {
        base.push(
          { edi_segment: 'BSN.2', entity_field: 'asn_number', required: true },
          { edi_segment: 'BSN.3', entity_field: 'ship_date', required: true },
          { edi_segment: 'PO1', entity_field: 'line_items', required: true },
        );
      }
    } else if (standard === 'EDIFACT') {
      if (transactionType === 'ORDERS') {
        base.push(
          { edi_segment: 'BGM.1', entity_field: 'po_number', required: true },
          { edi_segment: 'DTM', entity_field: 'order_date', required: false },
          { edi_segment: 'LIN', entity_field: 'line_items', required: true },
          { edi_segment: 'NAD', entity_field: 'parties', required: false },
        );
      } else if (transactionType === 'INVOIC') {
        base.push(
          { edi_segment: 'BGM.1', entity_field: 'invoice_number', required: true },
          { edi_segment: 'DTM', entity_field: 'invoice_date', required: false },
          { edi_segment: 'LIN', entity_field: 'line_items', required: true },
        );
      } else if (transactionType === 'DESADV') {
        base.push(
          { edi_segment: 'BGM.1', entity_field: 'asn_number', required: true },
          { edi_segment: 'DTM', entity_field: 'ship_date', required: false },
          { edi_segment: 'LIN', entity_field: 'line_items', required: true },
        );
      }
    }

    return base;
  }
}

function default_value_present(
  fieldMappings: Record<string, string>,
  ediKey: string,
): boolean {
  return ediKey in fieldMappings;
}
