/**
 * Pure P-Card domain math: card masking, policy-rule evaluation, split
 * detection, statement balancing and limit utilisation. Kept side-effect
 * free so it can be unit-tested without a database.
 */

export interface RuleLike {
  id: string;
  rule_type: string;
  severity: 'warning' | 'block';
  config: Record<string, any>;
}

export interface TxnLike {
  merchant_name: string;
  merchant_mcc?: string | null;
  category?: string | null;
  amount_base: number;
  txn_at: Date | string;
}

export interface RuleContext {
  /** Spend on this card in the current statement period, before this txn. */
  period_spend_so_far: number;
  /** Transactions on this card within the velocity window ending now. */
  recent_txns: TxnLike[];
}

export interface ViolationHit {
  rule_id: string;
  rule_type: string;
  severity: 'warning' | 'block';
  description: string;
}

/** Keep only the last 4 digits; never store or log a full PAN. */
export function maskCardNumber(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 4) return '****';
  return `****${digits.slice(-4)}`;
}

const asTime = (v: Date | string): number =>
  v instanceof Date ? v.getTime() : new Date(v).getTime();

/** Normalise an MCC code to a coarse spend category. */
export function classifyMcc(mcc?: string | null): string {
  if (!mcc) return 'Uncategorized';
  const code = Number(mcc);
  if (!Number.isFinite(code)) return 'Uncategorized';
  if (code >= 1 && code <= 1499) return 'Agriculture';
  if (code >= 1500 && code <= 2999) return 'Contracted Services';
  if (code >= 3000 && code <= 3299) return 'Travel & Lodging';
  if (code >= 3300 && code <= 3999) return 'Transportation';
  if (code >= 4000 && code <= 4799) return 'Utilities & Telecom';
  if (code >= 4800 && code <= 4999) return 'Government & Education';
  if (code >= 5000 && code <= 5599) return 'Wholesale & Retail Goods';
  if (code >= 5600 && code <= 5699) return 'Apparel & Accessories';
  if (code >= 5700 && code <= 5999) return 'Home & Office Supplies';
  if (code >= 6000 && code <= 6999) return 'Financial & Insurance';
  if (code >= 7000 && code <= 7999) return 'Business Services';
  if (code >= 8000 && code <= 8999) return 'Healthcare & Professional';
  if (code >= 9000 && code <= 9999) return 'Miscellaneous';
  return 'Uncategorized';
}

/**
 * Evaluate active policy rules against one transaction. Returns every hit
 * (not just the first) so a single charge can raise several violations.
 */
export function evaluateRules(
  rules: RuleLike[],
  txn: TxnLike,
  ctx: RuleContext,
): ViolationHit[] {
  const hits: ViolationHit[] = [];
  const mcc = (txn.merchant_mcc || '').trim();
  const merchant = (txn.merchant_name || '').toLowerCase();
  const now = asTime(txn.txn_at);

  for (const rule of rules) {
    const cfg = rule.config || {};
    switch (rule.rule_type) {
      case 'mcc_blocklist': {
        const list: string[] = cfg.mccs || [];
        if (mcc && list.map(String).includes(mcc)) {
          hits.push({
            rule_id: rule.id,
            rule_type: rule.rule_type,
            severity: rule.severity,
            description: `MCC ${mcc} is blocklisted (${rule.config?.label || 'blocked category'})`,
          });
        }
        break;
      }
      case 'mcc_allowlist': {
        const list: string[] = cfg.mccs || [];
        if (list.length > 0 && (!mcc || !list.map(String).includes(mcc))) {
          hits.push({
            rule_id: rule.id,
            rule_type: rule.rule_type,
            severity: rule.severity,
            description: `MCC ${mcc || 'unknown'} is not on the allowlist`,
          });
        }
        break;
      }
      case 'merchant_blocklist': {
        const list: string[] = (cfg.merchants || []).map((m: string) =>
          String(m).toLowerCase(),
        );
        if (list.some((m) => m && merchant.includes(m))) {
          hits.push({
            rule_id: rule.id,
            rule_type: rule.rule_type,
            severity: rule.severity,
            description: `Merchant "${txn.merchant_name}" is blocklisted`,
          });
        }
        break;
      }
      case 'per_txn_cap': {
        const cap = Number(cfg.amount);
        if (Number.isFinite(cap) && cap > 0 && txn.amount_base > cap) {
          hits.push({
            rule_id: rule.id,
            rule_type: rule.rule_type,
            severity: rule.severity,
            description: `Transaction ${txn.amount_base.toFixed(2)} exceeds per-transaction cap ${cap.toFixed(2)}`,
          });
        }
        break;
      }
      case 'monthly_cap': {
        const cap = Number(cfg.amount);
        const projected = ctx.period_spend_so_far + txn.amount_base;
        if (Number.isFinite(cap) && cap > 0 && projected > cap) {
          hits.push({
            rule_id: rule.id,
            rule_type: rule.rule_type,
            severity: rule.severity,
            description: `Projected period spend ${projected.toFixed(2)} exceeds monthly cap ${cap.toFixed(2)}`,
          });
        }
        break;
      }
      case 'velocity': {
        const count = Number(cfg.count);
        const windowMin = Number(cfg.window_minutes) || 60;
        if (Number.isFinite(count) && count > 0) {
          const inWindow = ctx.recent_txns.filter(
            (t) => now - asTime(t.txn_at) <= windowMin * 60_000,
          ).length;
          if (inWindow + 1 > count) {
            hits.push({
              rule_id: rule.id,
              rule_type: rule.rule_type,
              severity: rule.severity,
              description: `${inWindow + 1} transactions within ${windowMin} minutes exceeds velocity limit ${count}`,
            });
          }
        }
        break;
      }
      case 'split_txn': {
        const windowMin = Number(cfg.window_minutes) || 30;
        const combined = Number(cfg.combined_amount);
        const onlyMerchant = cfg.merchant ? String(cfg.merchant).toLowerCase() : null;
        const same = ctx.recent_txns.filter((t) => {
          if (now - asTime(t.txn_at) > windowMin * 60_000) return false;
          if (onlyMerchant && !(t.merchant_name || '').toLowerCase().includes(onlyMerchant))
            return false;
          return true;
        });
        const total = same.reduce((s, t) => s + t.amount_base, 0) + txn.amount_base;
        if (Number.isFinite(combined) && combined > 0 && total > combined && same.length > 0) {
          hits.push({
            rule_id: rule.id,
            rule_type: rule.rule_type,
            severity: rule.severity,
            description: `Possible split purchase: ${same.length + 1} transactions totalling ${total.toFixed(2)} within ${windowMin} minutes exceed ${combined.toFixed(2)}`,
          });
        }
        break;
      }
      case 'category_cap': {
        const caps: Record<string, number> = cfg.categories || {};
        const cat = txn.category || classifyMcc(txn.merchant_mcc);
        const cap = Number(caps[cat]);
        if (Number.isFinite(cap) && cap > 0 && txn.amount_base > cap) {
          hits.push({
            rule_id: rule.id,
            rule_type: rule.rule_type,
            severity: rule.severity,
            description: `Spend ${txn.amount_base.toFixed(2)} in category "${cat}" exceeds category cap ${cap.toFixed(2)}`,
          });
        }
        break;
      }
    }
  }
  return hits;
}

/** Percentage (0-100+) of a limit consumed. */
export function utilization(limit: number | null | undefined, used: number): number {
  const l = Number(limit);
  if (!Number.isFinite(l) || l <= 0) return 0;
  return Math.round((used / l) * 10000) / 100;
}

export interface StatementLine {
  amount_base: number;
  status: string;
}

export interface StatementTotals {
  spend: number;
  credits: number;
  txn_count: number;
  closing_balance: number;
}

/**
 * Roll a statement forward: closing = opening + spend - credits - payments.
 * Voided transactions are excluded from spend.
 */
export function computeStatementTotals(
  openingBalance: number,
  lines: StatementLine[],
  payments: number,
): StatementTotals {
  const round2 = (n: number) => Math.round(n * 100) / 100;
  let spend = 0;
  let credits = 0;
  let count = 0;
  for (const l of lines) {
    if (l.status === 'void') continue;
    count += 1;
    if (l.amount_base < 0) credits += -l.amount_base;
    else spend += l.amount_base;
  }
  return {
    spend: round2(spend),
    credits: round2(credits),
    txn_count: count,
    closing_balance: round2(openingBalance + spend - credits - payments),
  };
}

/** Match rate (0-100) of a statement reconciliation. */
export function matchRate(totalAmount: number, matchedAmount: number): number {
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) return 0;
  return Math.round((matchedAmount / totalAmount) * 10000) / 100;
}

const pad2 = (n: number) => String(n).padStart(2, '0');
export const toDateStr = (d: Date): string =>
  `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;

/**
 * Statement period containing `ref` for a cycle closing on `cycleDay`
 * (1-28). Returns [start, end] as YYYY-MM-DD strings, end being the day
 * before the next cycle day.
 */
export function statementPeriodFor(
  ref: Date,
  cycleDay: number,
): [string, string] {
  const day = Math.min(Math.max(1, Math.floor(cycleDay) || 1), 28);
  const y = ref.getUTCFullYear();
  const m = ref.getUTCMonth();
  const d = ref.getUTCDate();
  let startYear = y;
  let startMonth = m;
  if (d < day) {
    startMonth -= 1;
    if (startMonth < 0) {
      startMonth = 11;
      startYear -= 1;
    }
  }
  const start = new Date(Date.UTC(startYear, startMonth, day));
  let endYear = startYear;
  let endMonth = startMonth + 1;
  if (endMonth > 11) {
    endMonth = 0;
    endYear += 1;
  }
  const nextCycle = new Date(Date.UTC(endYear, endMonth, day));
  const end = new Date(nextCycle.getTime() - 86_400_000);
  return [toDateStr(start), toDateStr(end)];
}
