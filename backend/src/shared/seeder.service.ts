import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class SeederService implements OnApplicationBootstrap {
  private readonly logger = new Logger(SeederService.name);

  constructor(private readonly dataSource: DataSource) {}

  /**
   * Run a parameterised statement on either Postgres or SQLite. The seed SQL is
   * written with Postgres `$n` placeholders; SQLite needs positional `?` and
   * does not support re-using the same numbered placeholder.
   */
  private async query(sql: string, params: any[] = []): Promise<any> {
    const isSqlite = this.dataSource.options.type === 'better-sqlite3';
    if (!isSqlite) return this.dataSource.query(sql, params);

    const bound: any[] = [];
    const converted = sql.replace(/\$(\d+)/g, (_match, index: string) => {
      bound.push(params[Number(index) - 1]);
      return '?';
    });
    return this.dataSource.query(converted, bound);
  }

  async onApplicationBootstrap() {
    if (process.env.NODE_ENV === 'production') {
      return;
    }

    if (process.env.CLEAN_LEGACY_SEEDED_DATA === 'false') {
      this.logger.log(
        'Legacy seeded data cleanup disabled by CLEAN_LEGACY_SEEDED_DATA=false.',
      );
      return;
    }

    try {
      const removed = await this.removeLegacySeededData();
      if (removed > 0) {
        this.logger.log(`Removed ${removed} legacy seeded records.`);
      }
      await this.seedDefaultApprovalPolicies();
      await this.seedDefaultExchangeRates();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Legacy seeded data cleanup or policy seeding skipped: ${message}`,
      );
    }
  }

  private async removeLegacySeededData(): Promise<number> {
    const statements = [
      `DELETE FROM procurement_supplier_product_matches
       WHERE bom_item_id LIKE 'd0000000-%'
          OR supplier_profile_id IN (
            SELECT id FROM public_supplier_profiles WHERE org_id LIKE 'f0000000-%'
          )`,
      `DELETE FROM procurement_blueprint_items
       WHERE id LIKE 'd0000000-%' OR blueprint_id LIKE 'b0000000-%'`,
      `DELETE FROM procurement_blueprints
       WHERE id LIKE 'b0000000-%'`,
      `DELETE FROM catalog_product_images
       WHERE product_id IN (
         SELECT id FROM catalog_products WHERE organization_id LIKE 'f0000000-%'
       )`,
      `DELETE FROM catalog_price_tiers
       WHERE product_id IN (
         SELECT id FROM catalog_products WHERE organization_id LIKE 'f0000000-%'
       )`,
      `DELETE FROM catalog_specifications
       WHERE product_id IN (
         SELECT id FROM catalog_products WHERE organization_id LIKE 'f0000000-%'
       )`,
      `DELETE FROM catalog_product_variants
       WHERE product_id IN (
         SELECT id FROM catalog_products WHERE organization_id LIKE 'f0000000-%'
       )`,
      `DELETE FROM catalog_supplier_product_links
       WHERE product_id IN (
         SELECT id FROM catalog_products WHERE organization_id LIKE 'f0000000-%'
       )`,
      `DELETE FROM catalog_products
       WHERE organization_id LIKE 'f0000000-%'`,
      `DELETE FROM public_supplier_profiles
       WHERE org_id LIKE 'f0000000-%'`,
      `DELETE FROM company_profiles
       WHERE org_id LIKE 'f0000000-%'`,
      `DELETE FROM iam_organization_connections
       WHERE sender_org_id LIKE 'f0000000-%'
          OR receiver_org_id LIKE 'f0000000-%'`,
      `DELETE FROM iam_organizations
       WHERE id LIKE 'f0000000-%'`,
    ];

    let removed = 0;
    for (const statement of statements) {
      try {
        const result = await this.dataSource.query(statement);
        removed += this.countAffectedRows(result);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.warn(`Legacy cleanup statement skipped: ${message}`);
      }
    }
    return removed;
  }

  private countAffectedRows(result: unknown): number {
    if (Array.isArray(result)) {
      const metadata = result.find(
        (item) => item && typeof item === 'object' && 'changes' in item,
      ) as { changes?: number } | undefined;
      return Number(metadata?.changes || 0);
    }

    if (result && typeof result === 'object') {
      const value = result as { affectedRows?: number; rowCount?: number };
      return Number(value.affectedRows || value.rowCount || 0);
    }

    return 0;
  }

  /**
   * Always emit numbered `$n` placeholders. `query()` rewrites them to `?`
   * for SQLite and builds the matching parameter list. Emitting raw `?` here
   * produced zero bound parameters, which is why seeding used to fail with
   * "Too few parameter values were provided".
   */
  private placeholders(count: number): string {
    return Array.from({ length: count }, (_, i) => `$${i + 1}`).join(', ');
  }

  private async seedDefaultApprovalPolicies(): Promise<void> {
    const orgId = '5392bd32-02a7-456f-a4bd-da6300fecc02';
    try {
      const policies = await this.query(
        `SELECT id FROM procurement_approval_policies WHERE organization_id = ${this.placeholders(1)}`,
        [orgId],
      );
      if (!policies || policies.length === 0) {
        const policyId = uuidv4();
        const rules = JSON.stringify({
          min_amount: 100000,
          max_amount: 10000000,
          categories: ['*'],
          required_approvers: 1,
          escalation_after_hours: 24,
        });
        const approvalChain = JSON.stringify([
          {
            step: 1,
            role: 'approver',
            approver_type: 'role',
          },
        ]);
        await this.query(
          `INSERT INTO procurement_approval_policies 
           (id, organization_id, name, description, rules, approval_chain, is_active, created_at, updated_at) 
           VALUES (${this.placeholders(6)}, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
          [
            policyId,
            orgId,
            'Standard Procurement Policy',
            'Requires management approval for any PO transaction value between INR 100,000 and INR 10,000,000.',
            rules,
            approvalChain,
          ],
        );
        this.logger.log(
          `Seeded standard approval policy for organization ${orgId}`,
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Failed to seed default approval policy: ${msg}`);
    }
  }

  private async seedDefaultExchangeRates(): Promise<void> {
    try {
      const rates = await this.query(
        `SELECT id FROM payment_exchange_rates LIMIT 1`,
      );
      if (!rates || rates.length === 0) {
        const defaultRates = [
          { from: 'USD', to: 'INR', rate: 83.0 },
          { from: 'INR', to: 'USD', rate: 0.012 },
          { from: 'EUR', to: 'INR', rate: 90.0 },
          { from: 'INR', to: 'EUR', rate: 0.011 },
          { from: 'GBP', to: 'INR', rate: 105.0 },
          { from: 'INR', to: 'GBP', rate: 0.0095 },
          { from: 'USD', to: 'EUR', rate: 0.92 },
          { from: 'EUR', to: 'USD', rate: 1.09 },
        ];
        for (const r of defaultRates) {
          const id = uuidv4();
          await this.query(
            `INSERT INTO payment_exchange_rates 
             (id, from_currency, to_currency, rate, created_at, updated_at) 
             VALUES (${this.placeholders(4)}, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
            [id, r.from, r.to, r.rate],
          );
        }
        this.logger.log('Seeded default currency exchange rates.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Failed to seed default exchange rates: ${msg}`);
    }
  }
}
