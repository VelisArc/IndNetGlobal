/** Pure, dependency-free accounting math for the general ledger. */

/** Round to 2 decimal places using banker's-style half-up on the magnitude. */
export function round2(value: number): number {
  const scaled = Math.round(value * 100);
  return scaled / 100;
}

/** Sum a list of amounts, guarding against non-numeric input. */
export function sumAmounts(amounts: number[]): number {
  let total = 0;
  for (const a of amounts) {
    const n = Number(a);
    if (!Number.isFinite(n)) continue;
    total += n;
  }
  return round2(total);
}

/** Compute the signed balance of an account given its normal balance side. */
export function signedBalance(
  debitTurnover: number,
  creditTurnover: number,
  openingBalance: number,
  normalBalance: 'debit' | 'credit',
): number {
  const debitTotal = round2(openingBalance + debitTurnover);
  const creditTotal = round2(creditTurnover);
  if (normalBalance === 'debit') {
    return round2(debitTotal - creditTotal);
  }
  return round2(creditTotal - debitTotal);
}

/** Validate that a journal entry is balanced (total debits == total credits). */
export function isBalanced(
  totalDebit: number,
  totalCredit: number,
  tolerance: number = 0.01,
): boolean {
  return Math.abs(round2(totalDebit) - round2(totalCredit)) <= tolerance;
}

/** Build a trial balance line for a single account. */
export interface TrialBalanceLine {
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  normalBalance: 'debit' | 'credit';
  openingDebit: number;
  openingCredit: number;
  debitTurnover: number;
  creditTurnover: number;
  closingDebit: number;
  closingCredit: number;
  balance: number;
  balanceSide: 'debit' | 'credit';
}

export function buildTrialBalanceLine({
  accountId,
  accountCode,
  accountName,
  accountType,
  normalBalance,
  openingBalance,
  debitTurnover,
  creditTurnover,
}: {
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  normalBalance: 'debit' | 'credit';
  openingBalance: number;
  debitTurnover: number;
  creditTurnover: number;
}): TrialBalanceLine {
  const openingDebit =
    normalBalance === 'debit' ? round2(Math.max(openingBalance, 0)) : 0;
  const openingCredit =
    normalBalance === 'credit' ? round2(Math.max(openingBalance, 0)) : 0;

  const debitTurnoverRounded = round2(debitTurnover);
  const creditTurnoverRounded = round2(creditTurnover);

  let closingDebit = 0;
  let closingCredit = 0;
  let balance = 0;
  let balanceSide: 'debit' | 'credit' = 'debit';

  if (normalBalance === 'debit') {
    balance = round2(openingDebit + debitTurnoverRounded - creditTurnoverRounded - openingCredit);
    if (balance >= 0) {
      closingDebit = balance;
      balanceSide = 'debit';
    } else {
      closingCredit = Math.abs(balance);
      balanceSide = 'credit';
    }
  } else {
    balance = round2(openingCredit + creditTurnoverRounded - debitTurnoverRounded - openingDebit);
    if (balance >= 0) {
      closingCredit = balance;
      balanceSide = 'credit';
    } else {
      closingDebit = Math.abs(balance);
      balanceSide = 'debit';
    }
  }

  return {
    accountId,
    accountCode,
    accountName,
    accountType,
    normalBalance,
    openingDebit,
    openingCredit,
    debitTurnover: debitTurnoverRounded,
    creditTurnover: creditTurnoverRounded,
    closingDebit: round2(closingDebit),
    closingCredit: round2(closingCredit),
    balance: round2(balance),
    balanceSide,
  };
}

/** Trial balance summary with balance check. */
export interface TrialBalanceSummary {
  totalDebit: number;
  totalCredit: number;
  outOfBalance: number;
  balanced: boolean;
  lineCount: number;
}

export function buildTrialBalanceSummary(lines: TrialBalanceLine[]): TrialBalanceSummary {
  const totalDebit = round2(sumAmounts(lines.map((l) => l.closingDebit)));
  const totalCredit = round2(sumAmounts(lines.map((l) => l.closingCredit)));
  const outOfBalance = round2(totalDebit - totalCredit);
  return {
    totalDebit,
    totalCredit,
    outOfBalance,
    balanced: Math.abs(outOfBalance) <= 0.01,
    lineCount: lines.length,
  };
}

/** Account grouping for balance sheet / P&L presentation. */
export interface AccountGroup {
  type: string;
  label: string;
  normalBalance: 'debit' | 'credit';
  openingDebit: number;
  openingCredit: number;
  debitTurnover: number;
  creditTurnover: number;
  closingDebit: number;
  closingCredit: number;
  balance: number;
}

export function groupByAccountType(lines: TrialBalanceLine[]): AccountGroup[] {
  const groups = new Map<string, AccountGroup>();
  const typeLabels: Record<string, string> = {
    asset: 'Assets',
    liability: 'Liabilities',
    equity: 'Equity',
    revenue: 'Revenue',
    expense: 'Expense',
    cost_of_goods_sold: 'Cost of Goods Sold',
  };
  for (const line of lines) {
    const existing = groups.get(line.accountType);
    if (existing) {
      existing.openingDebit = round2(existing.openingDebit + line.openingDebit);
      existing.openingCredit = round2(existing.openingCredit + line.openingCredit);
      existing.debitTurnover = round2(existing.debitTurnover + line.debitTurnover);
      existing.creditTurnover = round2(existing.creditTurnover + line.creditTurnover);
      existing.closingDebit = round2(existing.closingDebit + line.closingDebit);
      existing.closingCredit = round2(existing.closingCredit + line.closingCredit);
      existing.balance = round2(existing.balance + line.balance);
    } else {
      groups.set(line.accountType, {
        type: line.accountType,
        label: typeLabels[line.accountType] ?? line.accountType,
        normalBalance: line.normalBalance,
        openingDebit: line.openingDebit,
        openingCredit: line.openingCredit,
        debitTurnover: line.debitTurnover,
        creditTurnover: line.creditTurnover,
        closingDebit: line.closingDebit,
        closingCredit: line.closingCredit,
        balance: line.balance,
      });
    }
  }
  return Array.from(groups.values());
}
