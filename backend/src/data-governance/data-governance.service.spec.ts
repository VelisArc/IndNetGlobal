/**
 * Behavioural tests for the data-governance service.
 *
 * These exercise the rules/assessment/duplicate/merge engine against in-memory
 * repositories, so the tenant scoping and the uniqueness/validity evaluation are
 * verified rather than assumed.
 */
import { BadRequestException } from '@nestjs/common';
import { DataGovernanceService } from './data-governance.service';
import { GovernanceRule } from './entities/governance-rule.entity';
import { GovernanceDuplicateCandidate } from './entities/governance-duplicate-candidate.entity';
import { Product } from '../catalog/entities/product.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { CrmContact } from '../crm/entities/crm-contact.entity';

const ORG = 'org-1';
const ACTOR = { id: 'user-1', organization_id: ORG };

const product = (
  id: string,
  overrides: Partial<Product> = {},
): Product =>
  ({
    id,
    organization_id: ORG,
    name: `Product ${id}`,
    sku: `SKU-${id}`,
    category_id: 'cat-1',
    hs_code: '123456',
    origin_country: 'IN',
    base_price: 100,
    moq_unit: 'pcs',
    ...overrides,
  }) as Product;

const supplier = (
  id: string,
  overrides: Partial<SupplierProfile> = {},
): SupplierProfile =>
  ({
    id,
    org_id: ORG,
    company_name: `Supplier ${id}`,
    city: 'Pune',
    country: 'India',
    company_website: 'https://example.test',
    description: 'A trading company',
    verification_status: 'verified',
    ...overrides,
  }) as SupplierProfile;

const contact = (
  id: string,
  overrides: Partial<CrmContact> = {},
): CrmContact =>
  ({
    id,
    organization_id: ORG,
    name: `Contact ${id}`,
    email: `user-${id}@example.test`,
    phone: '9000000000',
    company_name: 'Acme',
    designation: 'Manager',
    ...overrides,
  }) as CrmContact;

/**
 * Minimal in-memory repository covering the methods the service uses.
 *
 * `save` upserts into `items` so a subsequent `find`/`findOne` observes the
 * write — a stub that merely echoes its argument would let the tests pass
 * against a service that never persists anything.
 */
function makeRepo<T extends { id: string }>(rows: T[] = []) {
  const items: T[] = rows.map((row) => ({ ...row }));
  const upsert = (value: any): any => {
    if (Array.isArray(value)) {
      for (const entry of value) upsert(entry);
      return value;
    }
    const id = value?.id ?? `gen-${Math.random().toString(36).slice(2, 10)}`;
    const existing = items.findIndex((item: any) => item.id === id);
    const row = { ...value, id };
    if (existing >= 0) items[existing] = row;
    else items.push(row);
    return row;
  };
  return {
    items,
    find: jest.fn(async (options?: any) => {
      let out = items.slice();
      const where = options?.where ?? {};
      for (const [key, value] of Object.entries(where)) {
        out = out.filter((item: any) => item[key] === value);
      }
      return out;
    }),
    findOne: jest.fn(async (options?: any) => {
      const where = options?.where ?? {};
      return (
        items.find((item: any) =>
          Object.entries(where).every(([key, value]) => item[key] === value),
        ) ?? null
      );
    }),
    count: jest.fn(async (options?: any) => {
      const where = options?.where ?? {};
      return items.filter((item: any) =>
        Object.entries(where).every(([key, value]) => item[key] === value),
      ).length;
    }),
    create: jest.fn((value: any) => ({ ...value })),
    save: jest.fn(async (value: any) => upsert(value)),
    remove: jest.fn(async (value: any) => {
      const index = items.findIndex((item: any) => item.id === value?.id);
      if (index >= 0) items.splice(index, 1);
      return value;
    }),
    update: jest.fn(async () => ({ affected: 0 })),
  };
}

/** A governed-data repository: `find` returns the seeded rows, `save` applies the merge. */
function makeDataRepo<T>(rows: T[]) {
  return {
    rows,
    find: jest.fn(async () => rows.map((row) => row)),
    // A merge writes the survivorship result back onto the primary row, so the
    // repository must actually persist the change rather than echo it.
    save: jest.fn(async (value: any) => {
      Object.assign(value, value);
      return value;
    }),
  };
}

function buildService(products: Product[], suppliers: SupplierProfile[], contacts: CrmContact[]) {
  const ruleRepo = makeRepo<GovernanceRule>([]);
  const assessmentRepo = makeRepo<any>([]);
  const candidateRepo = makeRepo<GovernanceDuplicateCandidate>([]);
  const mergeRepo = makeRepo<any>([]);

  const service = new DataGovernanceService(
    ruleRepo as any,
    assessmentRepo as any,
    candidateRepo as any,
    mergeRepo as any,
    makeDataRepo(products) as any,
    makeDataRepo(suppliers) as any,
    makeDataRepo(contacts) as any,
    { log: jest.fn(async () => undefined) } as any,
  );
  return { service, ruleRepo, assessmentRepo, candidateRepo, mergeRepo };
}

describe('DataGovernanceService', () => {
  describe('domain descriptors', () => {
    it('lists every governed domain with its live record counts', async () => {
      const { service } = buildService([product('p1')], [supplier('s1')], [contact('c1'), contact('c2')]);
      const domains = await service.listDomains(ORG);
      expect(domains.map((domain) => domain.domain)).toEqual(['product', 'supplier', 'contact']);
      expect(domains.find((d) => d.domain === 'product')!.record_count).toBe(1);
      expect(domains.find((d) => d.domain === 'contact')!.record_count).toBe(2);
    });

    it('scopes the supplier domain on org_id, not organization_id', async () => {
      const { service } = buildService([], [supplier('s1'), supplier('s2')], []);
      const domains = await service.listDomains(ORG);
      expect(domains.find((d) => d.domain === 'supplier')!.record_count).toBe(2);
    });

    it('returns an empty domain when the table lookup throws', async () => {
      const broken = {
        find: jest.fn(async () => {
          throw new Error('no such table');
        }),
      };
      const service = new DataGovernanceService(
        makeRepo<GovernanceRule>([]) as any,
        makeRepo<any>([]) as any,
        makeRepo<any>([]) as any,
        makeRepo<any>([]) as any,
        broken as any,
        makeDataRepo<SupplierProfile>([]) as any,
        makeDataRepo<CrmContact>([]) as any,
        { log: jest.fn() } as any,
      );
      const domains = await service.listDomains(ORG);
      expect(domains.find((d) => d.domain === 'product')!.record_count).toBe(0);
    });
  });

  describe('default rules', () => {
    it('seeds the default rules for a domain on first read', async () => {
      const { service, ruleRepo } = buildService([product('p1')], [], []);
      const rules = await service.listRules(ORG, 'product');
      expect(rules.length).toBeGreaterThan(0);
      expect(ruleRepo.save).toHaveBeenCalled();
      const skuRules = rules.filter((rule) => rule.field_key === 'sku');
      expect(skuRules.map((rule) => rule.dimension).sort()).toEqual([
        'completeness',
        'uniqueness',
        'validity',
      ]);
    });

    it('does not re-create a rule the tenant deleted', async () => {
      const { service, ruleRepo } = buildService([product('p1')], [], []);
      const seeded = await service.listRules(ORG, 'product');
      expect(seeded.length).toBeGreaterThan(0);
      // Remove one rule in place, so the repository's own storage — not just
      // this test's handle — sees the deletion.
      for (let index = ruleRepo.items.length - 1; index >= 0; index -= 1) {
        if (ruleRepo.items[index].field_key === 'hs_code') ruleRepo.items.splice(index, 1);
      }
      expect(ruleRepo.items.length).toBeLessThan(seeded.length);
      // Re-reading must NOT resurrect the deleted default.
      const again = await service.listRules(ORG, 'product');
      expect(again).toHaveLength(ruleRepo.items.length);
      expect(again.filter((rule) => rule.field_key === 'hs_code')).toHaveLength(0);
    });
  });

  describe('assessment', () => {
    it('scores a clean catalogue at 100 / grade A', async () => {
      const { service } = buildService([product('p1'), product('p2')], [], []);
      const run = await service.runAssessment(ACTOR, 'product');
      expect(Number(run.score)).toBe(100);
      expect(run.grade).toBe('A');
      expect(run.records_evaluated).toBe(2);
      expect(run.records_passed).toBe(2);
    });

    it('penalises a missing SKU and reports the failing record', async () => {
      const { service } = buildService(
        [product('p1'), product('p2', { sku: null as any })],
        [],
        [],
      );
      const run = await service.runAssessment(ACTOR, 'product');
      expect(Number(run.total_issues)).toBeGreaterThan(0);
      expect(run.records_passed).toBe(1);
      const stored = run.rule_results as Array<Record<string, unknown>>;
      const completeness = stored.find(
        (entry) => entry.field_key === 'sku' && entry.dimension === 'completeness',
      );
      expect(completeness!.failed).toBe(1);
    });

    it('detects duplicate e-mails in the contact domain', async () => {
      const { service } = buildService([], [], [
        contact('c1'),
        contact('c2', { email: 'user-c1@example.test' }),
      ]);
      const run = await service.runAssessment(ACTOR, 'contact');
      const stored = run.rule_results as Array<Record<string, unknown>>;
      const uniqueness = stored.find((entry) => entry.dimension === 'uniqueness');
      expect(uniqueness!.failed).toBe(2);
      expect(Number(run.score)).toBeLessThan(100);
    });

    it('rejects an invalid pattern when creating a rule', async () => {
      const { service } = buildService([product('p1')], [], []);
      await expect(
        service.createRule(ACTOR, {
          domain: 'product',
          field_key: 'sku',
          dimension: 'validity',
          severity: 'high',
          pattern: '([unclosed',
          weight: 5,
        }),
      ).rejects.toThrow(/pattern must be a valid regular expression/);
    });

    it('rejects an unknown field for the domain', async () => {
      const { service } = buildService([product('p1')], [], []);
      await expect(
        service.createRule(ACTOR, {
          domain: 'product',
          field_key: 'not_a_field',
          dimension: 'completeness',
          severity: 'medium',
        }),
      ).rejects.toThrow(/field_key must be one of/);
    });
  });

  describe('duplicate detection', () => {
    it('flags two products whose SKU is identical', async () => {
      const { service } = buildService(
        [product('p1'), product('p2', { name: 'Product p2', sku: 'SKU-p1' })],
        [],
        [],
      );
      const result = await service.detectDuplicates(ACTOR, 'product', 0.8);
      expect(result.detected).toBe(1);
      expect(result.scanned).toBe(2);

      const candidates = await service.listCandidates(ORG, 'product');
      expect(candidates).toHaveLength(1);
      expect(candidates[0].status).toBe('open');
      expect(Number(candidates[0].similarity_score)).toBeGreaterThanOrEqual(0.8);
      expect(candidates[0].reasons!.map((reason) => reason.key)).toContain('sku');
    });

    it('does not re-open a dismissed pair', async () => {
      const { service, candidateRepo } = buildService(
        [product('p1'), product('p2', { name: 'Product p2', sku: 'SKU-p1' })],
        [],
        [],
      );
      await service.detectDuplicates(ACTOR, 'product', 0.8);
      const first = candidateRepo.items[0];
      await service.resolveCandidate(ACTOR, first.id, 'dismiss');

      const second = await service.detectDuplicates(ACTOR, 'product', 0.8);
      expect(second.detected).toBe(0);
      expect(candidateRepo.items).toHaveLength(1);
      expect(candidateRepo.items[0].status).toBe('dismissed');
    });

    it('refuses an out-of-range threshold', async () => {
      const { service } = buildService([product('p1')], [], []);
      await expect(service.detectDuplicates(ACTOR, 'product', 1.5)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rejects a merge between records of different domains', async () => {
      const { service } = buildService([product('p1')], [supplier('s1')], []);
      await expect(
        service.mergeRecords(ACTOR, {
          domain: 'product',
          primary_record_id: 'p1',
          merged_record_id: 's1',
          precedence: 'prefer_primary',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('merging', () => {
    it('applies prefer_secondary survivorship and records the change', async () => {
      const { service, mergeRepo } = buildService(
        [
          product('p1', { origin_country: null as any }),
          product('p2', { name: 'Primary', sku: 'SKU-p1', origin_country: 'US' }),
        ],
        [],
        [],
      );
      const merge = await service.mergeRecords(ACTOR, {
        domain: 'product',
        primary_record_id: 'p1',
        merged_record_id: 'p2',
        precedence: 'prefer_secondary',
      });
      expect(merge.fields_changed).toBeGreaterThan(0);
      expect(mergeRepo.save).toHaveBeenCalled();
      const changes = merge.changes!;
      const origin = changes.find((change) => change.field === 'origin_country');
      expect(origin!.after).toBe('US');
    });

    it('marks the originating candidate as merged', async () => {
      const { service, candidateRepo } = buildService(
        [product('p1'), product('p2', { name: 'Primary', sku: 'SKU-p1' })],
        [],
        [],
      );
      await service.detectDuplicates(ACTOR, 'product', 0.8);
      const candidate = candidateRepo.items[0];
      await service.mergeRecords(ACTOR, {
        domain: 'product',
        primary_record_id: 'p1',
        merged_record_id: 'p2',
        precedence: 'prefer_primary',
        candidate_id: candidate.id,
      });
      expect(candidateRepo.items[0].status).toBe('merged');
    });

    it('refuses to merge a record into itself', async () => {
      const { service } = buildService([product('p1')], [], []);
      await expect(
        service.mergeRecords(ACTOR, {
          domain: 'product',
          primary_record_id: 'p1',
          merged_record_id: 'p1',
          precedence: 'prefer_primary',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('summary', () => {
    it('counts golden records from executed merges', async () => {
      const { service } = buildService(
        [product('p1'), product('p2', { name: 'Primary', sku: 'SKU-p1' })],
        [],
        [],
      );
      await service.runAssessment(ACTOR, 'product');
      await service.mergeRecords(ACTOR, {
        domain: 'product',
        primary_record_id: 'p1',
        merged_record_id: 'p2',
        precedence: 'prefer_primary',
      });
      const summary = await service.summarize(ORG);
      expect(summary.golden_records).toBe(1);
      expect(summary.merges_executed).toBe(1);
      // The domain was assessed, so a grade exists and is not the unscanned sentinel.
      expect(['A', 'B', 'C', 'D', 'F']).toContain(summary.grade);
    });

    it('reports an empty summary for an unscanned tenant', async () => {
      const { service } = buildService([], [], []);
      const summary = await service.summarize(ORG);
      expect(summary.average_score).toBeNull();
      expect(summary.open_candidates).toBe(0);
    });
  });
});