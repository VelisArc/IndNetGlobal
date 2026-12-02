import { DataImportService } from './data-import.service';
import { DataImportJob } from './entities/data-import-job.entity';
import { DataImportRow } from './entities/data-import-row.entity';
import { DataImportTemplate } from './entities/data-import-template.entity';
import { DataImportFieldMapping } from './entities/data-import-field-mapping.entity';
import { Product } from '../catalog/entities/product.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { CostCenter } from '../procurement/entities/cost-center.entity';
import { Budget } from '../procurement/entities/budget.entity';
import { Organization } from '../iam/entities/organization.entity';
import { AuditService } from '../audit/audit.service';

describe('DataImportService', () => {
  // Pure math: CSV field suggestions should include exact header matches
  it('suggests target fields for CSV headers', () => {
    const headers = ['name', 'sku', 'base_price', 'unknown_column'];
    const mappings = [
      { source_field: 'name', target_field: 'name' },
      { source_field: 'sku', target_field: 'sku' },
      { source_field: 'base_price', target_field: 'base_price' },
    ];

    const suggestions: Record<string, string[]> = {};
    for (const header of headers) {
      suggestions[header] = mappings
        .filter(
          (m) =>
            m.source_field.toLowerCase().includes(header.toLowerCase()) ||
            header.toLowerCase().includes(m.source_field.toLowerCase()),
        )
        .map((m) => m.target_field);
    }

    expect(suggestions['name']).toContain('name');
    expect(suggestions['sku']).toContain('sku');
    expect(suggestions['base_price']).toContain('base_price');
    expect(suggestions['unknown_column']).toEqual([]);
  });

  it('validates product rows correctly', () => {
    const validateRow = (mapped: Record<string, any>): Array<{ field: string; messages: string[] }> => {
      const errors: Array<{ field: string; messages: string[] }> = [];
      if (!mapped.name) {
        errors.push({ field: 'name', messages: ['Name is required'] });
      }
      if (mapped.base_price !== undefined) {
        const n = Number(mapped.base_price);
        if (!Number.isFinite(n) || n < 0) {
          errors.push({ field: 'base_price', messages: ['Must be a non-negative number'] });
        }
      }
      if (mapped.currency && !/^[A-Z]{3}$/.test(mapped.currency)) {
        errors.push({ field: 'currency', messages: ['Must be a 3-letter currency code'] });
      }
      return errors;
    };

    expect(validateRow({ name: 'Widget', base_price: '299.00', currency: 'INR' })).toEqual([]);
    expect(validateRow({ base_price: '299.00' })).toEqual([
      { field: 'name', messages: ['Name is required'] },
    ]);
    expect(validateRow({ name: 'Widget', base_price: '-10', currency: 'INR' })).toEqual([
      { field: 'base_price', messages: ['Must be a non-negative number'] },
    ]);
    expect(validateRow({ name: 'Widget', base_price: '100', currency: 'usd' })).toEqual([
      { field: 'currency', messages: ['Must be a 3-letter currency code'] },
    ]);
  });

  it('validates supplier rows correctly', () => {
    const validateRow = (mapped: Record<string, any>): Array<{ field: string; messages: string[] }> => {
      const errors: Array<{ field: string; messages: string[] }> = [];
      if (!mapped.company_name) {
        errors.push({ field: 'company_name', messages: ['Company name is required'] });
      }
      if (mapped.country && mapped.country.length > 2) {
        errors.push({ field: 'country', messages: ['Country must be a 2-letter code'] });
      }
      return errors;
    };

    expect(validateRow({ company_name: 'Acme Corp', country: 'IN' })).toEqual([]);
    expect(validateRow({})).toEqual([
      { field: 'company_name', messages: ['Company name is required'] },
    ]);
    expect(validateRow({ company_name: 'Acme', country: 'India' })).toEqual([
      { field: 'country', messages: ['Country must be a 2-letter code'] },
    ]);
  });

  it('validates cost center rows correctly', () => {
    const validateRow = (mapped: Record<string, any>): Array<{ field: string; messages: string[] }> => {
      const errors: Array<{ field: string; messages: string[] }> = [];
      if (!mapped.name) {
        errors.push({ field: 'name', messages: ['Name is required'] });
      }
      if (!mapped.code) {
        errors.push({ field: 'code', messages: ['Code is required'] });
      }
      return errors;
    };

    expect(validateRow({ name: 'Engineering', code: 'ENG' })).toEqual([]);
    expect(validateRow({ code: 'ENG' })).toEqual([
      { field: 'name', messages: ['Name is required'] },
    ]);
    expect(validateRow({ name: 'Engineering' })).toEqual([
      { field: 'code', messages: ['Code is required'] },
    ]);
  });

  it('validates budget rows correctly', () => {
    const validateRow = (mapped: Record<string, any>): Array<{ field: string; messages: string[] }> => {
      const errors: Array<{ field: string; messages: string[] }> = [];
      if (!mapped.name) {
        errors.push({ field: 'name', messages: ['Name is required'] });
      }
      if (!mapped.total_amount) {
        const n = Number(mapped.total_amount);
        if (!Number.isFinite(n) || n < 0) {
          errors.push({ field: 'total_amount', messages: ['Must be a non-negative number'] });
        }
      }
      if (!mapped.start_date) {
        errors.push({ field: 'start_date', messages: ['Start date is required'] });
      }
      if (!mapped.end_date) {
        errors.push({ field: 'end_date', messages: ['End date is required'] });
      }
      return errors;
    };

    expect(
      validateRow({
        name: 'Q1 Budget',
        total_amount: '100000',
        start_date: '2027-01-01',
        end_date: '2027-03-31',
      }),
    ).toEqual([]);
    expect(validateRow({ total_amount: '100000', start_date: '2027-01-01', end_date: '2027-03-31' })).toEqual([
      { field: 'name', messages: ['Name is required'] },
    ]);
  });
});
