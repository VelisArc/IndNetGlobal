/**
 * Pure consolidation arithmetic.
 *
 * The engine never trusts client totals: it re-sums every trial balance,
 * derives effective ownership through the entity tree, translates local
 * balances with period rates, matches intercompany legs and then produces a
 * balanced consolidated statement with minority interest and a translation
 * reserve. No Nest, TypeORM or database imports live here.
 */

export type AccountType = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
export type RateType = 'closing' | 'average' | 'historical';
export type ConsolidationMethod = 'full' | 'proportionate' | 'equity';

export interface TrialBalanceLineInput {
  account_code: string;
  account_name: string;
  account_type: AccountType;
  debit: number;
  credit: number;
}

export interface TrialBalanceTotals {
  total_debit: number;
  total_credit: number;
  difference: number;
  balanced: boolean;
  by_type: Record<AccountType, number>;
  line_count: number;
}

export interface FxRateInput {
  from_currency: string;
  to_currency: string;
  rate_type: RateType;
  rate: number;
}

export interface EntityInput {
  id: string;
  code: string;
  name: string;
  parent_id?: string | null;
  ownership_pct?: number;
  consolidation_method?: ConsolidationMethod;
  functional_currency: string;
  status?: string;
}

export interface TrialBalanceInput {
  entity_id: string;
  currency: string;
  lines: TrialBalanceLineInput[];
}

export interface IntercompanyInput {
  id: string;
  from_entity_id: string;
  to_entity_id: string;
  period: string;
  currency: string;
  amount: number;
  doc_type: string;
  reference: string;
}

export interface ManualEliminationInput {
  kind?: string;
  from_entity_id?: string | null;
  to_entity_id?: string | null;
  account_code?: string | null;
  account_name?: string | null;
  account_type?: AccountType | null;
  amount: number;
  description?: string | null;
}

export interface EliminationResult {
  kind: string;
  from_entity_id?: string | null;
  to_entity_id?: string | null;
  account_code?: string | null;
  account_name?: string | null;
  account_type?: AccountType | null;
  amount: number;
  description: string;
  auto_generated: boolean;
}

export interface EntityContribution {
  entity_id: string;
  code: string;
  name: string;
  method: ConsolidationMethod;
  ownership_pct: number;
  effective_pct: number;
  currency: string;
  assets: number;
  liabilities: number;
  equity: number;
  revenue: number;
  expenses: number;
  net_income: number;
  minority_interest: number;
  translation_reserve: number;
  included: boolean;
}

export interface ConsolidatedStatement {
  revenue: number;
  expenses: number;
  net_income: number;
  assets: number;
  liabilities: number;
  equity: number;
  equity_parent: number;
  minority_interest: number;
  translation_reserve: number;
  total_equity: number;
  balance_check: number;
  balanced: boolean;
}

export interface ConsolidationResult {
  period: string;
  base_currency: string;
  entities: EntityContribution[];
  eliminations: EliminationResult[];
  consolidated: ConsolidatedStatement;
  warnings: string[];
  matched_pairs: number;
  unmatched_transactions: number;
}

const EPSILON = 0.01;

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round4(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

function positive(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/**
 * Sum a trial balance. Asset and expense accounts are debit-positive; the
 * remaining classes are credit-positive. A balanced book has equal debits and
 * credits within one cent.
 */
export function summarizeTrialBalance(
  lines: TrialBalanceLineInput[],
): TrialBalanceTotals {
  const byType: Record<AccountType, number> = {
    asset: 0,
    liability: 0,
    equity: 0,
    revenue: 0,
    expense: 0,
  };
  let totalDebit = 0;
  let totalCredit = 0;
  for (const line of lines || []) {
    const debit = positive(line?.debit);
    const credit = positive(line?.credit);
    totalDebit += debit;
    totalCredit += credit;
    const type = line?.account_type;
    if (type && byType[type] !== undefined) {
      byType[type] += type === 'asset' || type === 'expense' ? debit - credit : credit - debit;
    }
  }
  const difference = round2(totalDebit - totalCredit);
  return {
    total_debit: round2(totalDebit),
    total_credit: round2(totalCredit),
    difference,
    balanced: Math.abs(difference) <= EPSILON,
    by_type: {
      asset: round2(byType.asset),
      liability: round2(byType.liability),
      equity: round2(byType.equity),
      revenue: round2(byType.revenue),
      expense: round2(byType.expense),
    },
    line_count: Array.isArray(lines) ? lines.length : 0,
  };
}

/**
 * Resolve a rate from the supplied period table. Direct pairs win, then an
 * inverse, then a USD cross. A missing rate is reported as null instead of a
 * guessed market value.
 */
export function resolveRate(
  rates: FxRateInput[],
  fromCurrency: string,
  toCurrency: string,
  rateType: RateType,
): number | null {
  const from = String(fromCurrency || '').toUpperCase();
  const to = String(toCurrency || '').toUpperCase();
  if (!from || !to) return null;
  if (from === to) return 1;

  const usable = (rates || []).filter(
    (rate) =>
      rate &&
      Number(rate.rate) > 0 &&
      String(rate.from_currency || '').toUpperCase() &&
      String(rate.to_currency || '').toUpperCase(),
  );
  const direct = usable.find(
    (rate) =>
      String(rate.from_currency).toUpperCase() === from &&
      String(rate.to_currency).toUpperCase() === to &&
      rate.rate_type === rateType,
  );
  if (direct) return Number(direct.rate);

  const inverse = usable.find(
    (rate) =>
      String(rate.from_currency).toUpperCase() === to &&
      String(rate.to_currency).toUpperCase() === from &&
      rate.rate_type === rateType,
  );
  if (inverse) return round4(1 / Number(inverse.rate));

  const fromUsd = usable.find(
    (rate) =>
      String(rate.from_currency).toUpperCase() === from &&
      String(rate.to_currency).toUpperCase() === 'USD' &&
      rate.rate_type === rateType,
  );
  const usdTo = usable.find(
    (rate) =>
      String(rate.from_currency).toUpperCase() === 'USD' &&
      String(rate.to_currency).toUpperCase() === to &&
      rate.rate_type === rateType,
  );
  if (fromUsd && usdTo) {
    return round4(Number(fromUsd.rate) * Number(usdTo.rate));
  }
  return null;
}

/**
 * Effective ownership follows the parent chain and multiplies direct stakes.
 * A cycle returns zero so a corrupt hierarchy cannot silently consolidate at
 * 100%. A root entity is owned 100% by the reporting group.
 */
export function effectiveOwnership(
  entityId: string,
  entities: EntityInput[],
): { pct: number; cycle: boolean; depth: number } {
  const byId = new Map((entities || []).map((entity) => [entity.id, entity]));
  let current = byId.get(entityId);
  if (!current) return { pct: 0, cycle: false, depth: 0 };
  let pct = 1;
  let depth = 0;
  const visited = new Set<string>();
  while (current) {
    if (visited.has(current.id)) return { pct: 0, cycle: true, depth };
    visited.add(current.id);
    const direct = Number(current.ownership_pct ?? 100);
    pct *= Math.min(100, Math.max(0, Number.isFinite(direct) ? direct : 100)) / 100;
    const parentId = current.parent_id;
    if (!parentId) break;
    current = byId.get(parentId);
    depth += 1;
    if (depth > 50) return { pct: 0, cycle: true, depth };
  }
  return { pct: round4(pct * 100), cycle: false, depth };
}

export interface IntercompanyPair {
  a: IntercompanyInput;
  b: IntercompanyInput;
  amount: number;
  difference: number;
  reference_match: boolean;
}

export interface IntercompanyMatchResult {
  pairs: IntercompanyPair[];
  unmatched: IntercompanyInput[];
}

/**
 * Pair opposite intercompany legs. Reference equality is preferred, then the
 * closest amount. A leg can only be used once. Amounts outside the tolerance
 * are not silently treated as equal.
 */
export function matchIntercompany(
  transactions: IntercompanyInput[],
  tolerance = 0.01,
): IntercompanyMatchResult {
  const open = (transactions || []).filter(
    (tx) =>
      tx &&
      Number(tx.amount) > 0 &&
      tx.from_entity_id !== tx.to_entity_id &&
      ['open', 'matched', 'disputed'].includes(String((tx as any).status || 'open')),
  );
  const used = new Set<string>();
  const pairs: IntercompanyPair[] = [];

  for (const a of open) {
    if (used.has(a.id)) continue;
    const candidates = open.filter(
      (b) =>
        !used.has(b.id) &&
        b.id !== a.id &&
        b.from_entity_id === a.to_entity_id &&
        b.to_entity_id === a.from_entity_id &&
        b.period === a.period &&
        String(b.currency).toUpperCase() === String(a.currency).toUpperCase(),
    );
    if (candidates.length === 0) continue;
    const referenceMatch = candidates.find(
      (b) => String(b.reference || '').trim() === String(a.reference || '').trim(),
    );
    const sorted = [...candidates].sort((x, y) => {
      const dx = Math.abs(Number(x.amount) - Number(a.amount));
      const dy = Math.abs(Number(y.amount) - Number(a.amount));
      return dx - dy;
    });
    const chosen = referenceMatch || sorted[0];
    const difference = round2(Math.abs(Number(chosen.amount) - Number(a.amount)));
    if (difference > Math.max(0, Number(tolerance) || 0)) continue;
    used.add(a.id);
    used.add(chosen.id);
    pairs.push({
      a,
      b: chosen,
      amount: round2(Math.min(Number(a.amount), Number(chosen.amount))),
      difference,
      reference_match: Boolean(referenceMatch),
    });
  }

  return {
    pairs,
    unmatched: open.filter((tx) => !used.has(tx.id)),
  };
}

function balanceElimination(
  pair: IntercompanyPair,
  kind: 'intercompany_balance' | 'intercompany_pl',
): EliminationResult {
  const docType = String(pair.a.doc_type || 'other');
  return {
    kind,
    from_entity_id: pair.a.from_entity_id,
    to_entity_id: pair.a.to_entity_id,
    account_code: kind === 'intercompany_balance' ? 'IC-BAL' : 'IC-PL',
    account_name:
      kind === 'intercompany_balance'
        ? 'Intercompany receivable/payable'
        : 'Intercompany revenue/expense',
    account_type: null,
    amount: pair.amount,
    description:
      kind === 'intercompany_balance'
        ? `Eliminate ${docType} balance ${pair.a.reference}`
        : `Eliminate ${docType} income/expense ${pair.a.reference}`,
    auto_generated: true,
  };
}

/** Build the double-sided eliminations for every matched pair. */
export function buildEliminations(pairs: IntercompanyPair[]): EliminationResult[] {
  const result: EliminationResult[] = [];
  for (const pair of pairs) {
    result.push(balanceElimination(pair, 'intercompany_balance'));
    const docType = String(pair.a.doc_type || 'other');
    if (['invoice', 'service', 'royalty', 'dividend'].includes(docType)) {
      result.push(balanceElimination(pair, 'intercompany_pl'));
    }
  }
  return result;
}

function translateLine(
  line: TrialBalanceLineInput,
  currency: string,
  baseCurrency: string,
  rates: FxRateInput[],
  warnings: string[],
): { debit: number; credit: number; missing: boolean } {
  const rateType: RateType =
    line.account_type === 'revenue' || line.account_type === 'expense'
      ? 'average'
      : line.account_type === 'equity'
        ? 'historical'
        : 'closing';
  let rate = resolveRate(rates, currency, baseCurrency, rateType);
  if (rate === null && rateType === 'historical') {
    rate = resolveRate(rates, currency, baseCurrency, 'closing');
    if (rate !== null) {
      warnings.push(
        `Historical rate ${currency}->${baseCurrency} missing; closing rate used for equity lines.`,
      );
    }
  }
  if (rate === null) {
    warnings.push(
      `Missing ${rateType} rate ${currency}->${baseCurrency}; account ${line.account_code} excluded.`,
    );
    return { debit: 0, credit: 0, missing: true };
  }
  return {
    debit: round2(positive(line.debit) * rate),
    credit: round2(positive(line.credit) * rate),
    missing: false,
  };
}

/**
 * Translate and consolidate every supplied trial balance. The result always
 * carries a balance check so a caller can refuse to post an unbalanced run.
 */
export function consolidate(input: {
  period: string;
  base_currency: string;
  entities: EntityInput[];
  trial_balances: TrialBalanceInput[];
  rates: FxRateInput[];
  intercompany?: IntercompanyInput[];
  manual_eliminations?: ManualEliminationInput[];
  tolerance?: number;
  eliminate_unmatched?: boolean;
}): ConsolidationResult {
  const warnings: string[] = [];
  const baseCurrency = String(input.base_currency || '').toUpperCase();
  const entities = input.entities || [];
  const entityById = new Map(entities.map((entity) => [entity.id, entity]));
  const contributions: EntityContribution[] = [];

  for (const tb of input.trial_balances || []) {
    const entity = entityById.get(tb.entity_id);
    if (!entity) {
      warnings.push(`Trial balance for unknown entity ${tb.entity_id} ignored.`);
      continue;
    }
    if (String(entity.status || 'active') !== 'active') {
      warnings.push(`Inactive entity ${entity.code} ignored.`);
      continue;
    }
    const totals = summarizeTrialBalance(tb.lines || []);
    if (!totals.balanced) {
      warnings.push(
        `Trial balance ${entity.code} ${input.period} is out of balance by ${totals.difference}.`,
      );
    }
    const method: ConsolidationMethod = entity.consolidation_method || 'full';
    const ownership = effectiveOwnership(entity.id, entities);
    if (ownership.cycle) {
      warnings.push(`Ownership cycle detected at entity ${entity.code}; entity excluded.`);
      continue;
    }
    if (method === 'equity') {
      warnings.push(
        `Entity ${entity.code} uses the equity method and is not line-by-line consolidated.`,
      );
      contributions.push({
        entity_id: entity.id,
        code: entity.code,
        name: entity.name,
        method,
        ownership_pct: Number(entity.ownership_pct ?? 100),
        effective_pct: ownership.pct,
        currency: tb.currency || entity.functional_currency,
        assets: 0,
        liabilities: 0,
        equity: 0,
        revenue: 0,
        expenses: 0,
        net_income: 0,
        minority_interest: 0,
        translation_reserve: 0,
        included: false,
      });
      continue;
    }

    const currency = String(tb.currency || entity.functional_currency || baseCurrency).toUpperCase();
    let assets = 0;
    let liabilities = 0;
    let equity = 0;
    let revenue = 0;
    let expenses = 0;
    let missingRate = false;
    for (const line of tb.lines || []) {
      const translated = translateLine(line, currency, baseCurrency, input.rates || [], warnings);
      if (translated.missing) {
        missingRate = true;
        continue;
      }
      const signed =
        line.account_type === 'asset' || line.account_type === 'expense'
          ? translated.debit - translated.credit
          : translated.credit - translated.debit;
      switch (line.account_type) {
        case 'asset':
          assets += signed;
          break;
        case 'liability':
          liabilities += signed;
          break;
        case 'equity':
          equity += signed;
          break;
        case 'revenue':
          revenue += signed;
          break;
        case 'expense':
          expenses += signed;
          break;
      }
    }
    if (missingRate) {
      warnings.push(`Entity ${entity.code} has lines excluded because of missing rates.`);
    }

    const factor =
      method === 'proportionate'
        ? Math.min(1, Math.max(0, ownership.pct / 100))
        : 1;
    const includedAssets = round2(assets * factor);
    const includedLiabilities = round2(liabilities * factor);
    const includedEquity = round2(equity * factor);
    const includedRevenue = round2(revenue * factor);
    const includedExpenses = round2(expenses * factor);
    const netIncome = round2(includedRevenue - includedExpenses);
    // The closing balance sheet and the average-rate profit do not translate
    // at the same rate; the residual is the cumulative translation adjustment.
    const translationReserve = round2(
      includedAssets - includedLiabilities - includedEquity - netIncome,
    );
    const nci =
      method === 'full'
        ? round2((includedEquity + netIncome) * (1 - Math.min(100, Math.max(0, ownership.pct)) / 100))
        : 0;

    contributions.push({
      entity_id: entity.id,
      code: entity.code,
      name: entity.name,
      method,
      ownership_pct: Number(entity.ownership_pct ?? 100),
      effective_pct: ownership.pct,
      currency,
      assets: includedAssets,
      liabilities: includedLiabilities,
      equity: includedEquity,
      revenue: includedRevenue,
      expenses: includedExpenses,
      net_income: netIncome,
      minority_interest: nci,
      translation_reserve: translationReserve,
      included: true,
    });
  }

  const activeWithBooks = contributions.filter((item) => item.included);
  const matched = matchIntercompany(input.intercompany || [], input.tolerance ?? 0.01);
  const eliminations = buildEliminations(matched.pairs);
  for (const tx of matched.unmatched) {
    warnings.push(
      `Unmatched intercompany ${tx.doc_type} ${tx.reference} ${tx.from_entity_id}->${tx.to_entity_id} ${tx.amount} ${tx.currency}.`,
    );
    if (input.eliminate_unmatched === true) {
      eliminations.push({
        kind: 'intercompany_balance',
        from_entity_id: tx.from_entity_id,
        to_entity_id: tx.to_entity_id,
        account_code: 'IC-UNMATCHED',
        account_name: 'Unmatched intercompany balance',
        account_type: null,
        amount: round2(Number(tx.amount) || 0),
        description: `Force-eliminated unmatched ${tx.doc_type} ${tx.reference}`,
        auto_generated: true,
      });
    }
  }

  for (const manual of input.manual_eliminations || []) {
    const amount = round2(Math.abs(Number(manual.amount) || 0));
    if (amount <= 0) continue;
    eliminations.push({
      kind: manual.kind || 'manual',
      from_entity_id: manual.from_entity_id || null,
      to_entity_id: manual.to_entity_id || null,
      account_code: manual.account_code || null,
      account_name: manual.account_name || null,
      account_type: manual.account_type || null,
      amount,
      description: manual.description || 'Manual consolidation elimination',
      auto_generated: false,
    });
  }

  let assets = activeWithBooks.reduce((sum, item) => sum + item.assets, 0);
  let liabilities = activeWithBooks.reduce((sum, item) => sum + item.liabilities, 0);
  let equity = activeWithBooks.reduce((sum, item) => sum + item.equity, 0);
  let revenue = activeWithBooks.reduce((sum, item) => sum + item.revenue, 0);
  let expenses = activeWithBooks.reduce((sum, item) => sum + item.expenses, 0);
  let minorityInterest = activeWithBooks.reduce(
    (sum, item) => sum + item.minority_interest,
    0,
  );
  let translationReserve = activeWithBooks.reduce(
    (sum, item) => sum + item.translation_reserve,
    0,
  );

  for (const elimination of eliminations) {
    switch (elimination.kind) {
      case 'intercompany_balance':
        assets -= elimination.amount;
        liabilities -= elimination.amount;
        break;
      case 'intercompany_pl':
        revenue -= elimination.amount;
        expenses -= elimination.amount;
        break;
      default:
        switch (elimination.account_type) {
          case 'asset':
            assets -= elimination.amount;
            break;
          case 'liability':
            liabilities -= elimination.amount;
            break;
          case 'equity':
            equity -= elimination.amount;
            break;
          case 'revenue':
            revenue -= elimination.amount;
            break;
          case 'expense':
            expenses -= elimination.amount;
            break;
          default:
            assets -= elimination.amount;
            liabilities -= elimination.amount;
        }
    }
  }

  assets = round2(assets);
  liabilities = round2(liabilities);
  equity = round2(equity);
  revenue = round2(revenue);
  expenses = round2(expenses);
  minorityInterest = round2(minorityInterest);
  translationReserve = round2(translationReserve);
  const netIncome = round2(revenue - expenses);
  const totalEquity = round2(equity + netIncome + translationReserve);
  const equityParent = round2(totalEquity - minorityInterest);
  const balanceCheck = round2(assets - liabilities - totalEquity);

  if (assets < 0 || liabilities < 0) {
    warnings.push(
      'Eliminations produced a negative asset or liability total; review matched intercompany legs.',
    );
  }
  if (Math.abs(balanceCheck) > EPSILON) {
    warnings.push(
      `Consolidated statement is out of balance by ${balanceCheck}; review rates, ownership and eliminations.`,
    );
  }

  return {
    period: input.period,
    base_currency: baseCurrency,
    entities: contributions,
    eliminations,
    consolidated: {
      revenue,
      expenses,
      net_income: netIncome,
      assets,
      liabilities,
      equity,
      equity_parent: equityParent,
      minority_interest: minorityInterest,
      translation_reserve: translationReserve,
      total_equity: totalEquity,
      balance_check: balanceCheck,
      balanced: Math.abs(balanceCheck) <= EPSILON,
    },
    warnings,
    matched_pairs: matched.pairs.length,
    unmatched_transactions: matched.unmatched.length,
  };
}
