/**
 * Bank payment hub math.
 *
 * Pure helpers for statement-balance roll-forward, payment-batch aggregation,
 * and transaction-to-invoice/payment matching tolerance used during bank
 * reconciliation. All amounts rounded to 2 decimals.
 */

export type StatementTxnView = {
  id: string;
  bankReference: string;
  transactionDate: Date;
  debitCredit: 'DBIT' | 'CRDT';
  amount: number;
  balanceAfter: number;
  counterpartyName?: string | null;
};

export type PaymentInstructionView = {
  id: string;
  paymentReference: string;
  amount: number;
  currency: string;
  valueDate: Date;
  beneficiaryName: string;
  status: string;
};

export type ReconciliationCandidate = {
  statementTransactionId: string;
  paymentInstructionId: string;
  amount: number;
  dateDiffDays: number;
  score: number;
  reason: string;
};

export type BalanceRollForward = {
  openingBalance: number;
  totalDebits: number;
  totalCredits: number;
  closingBalance: number;
  computedBalance: number;
  balanceDifference: number;
  balanced: boolean;
};

export type BatchSummary = {
  paymentCount: number;
  totalAmount: number;
  byCurrency: Record<string, { count: number; total: number }>;
};

const CENT = 100;
function round2(value: number): number {
  return Math.round(value * CENT) / CENT;
}

/** Roll forward a statement balance from opening + transactions. */
export function rollForwardBalance(
  openingBalance: number,
  transactions: StatementTxnView[],
): BalanceRollForward {
  let debits = 0;
  let credits = 0;
  for (const tx of transactions) {
    if (tx.debitCredit === 'DBIT') debits = round2(debits + tx.amount);
    else credits = round2(credits + tx.amount);
  }
  const computed = round2(openingBalance - debits + credits);
  const last = transactions[transactions.length - 1];
  const closing = last ? last.balanceAfter : computed;
  const difference = round2(closing - computed);
  return {
    openingBalance: round2(openingBalance),
    totalDebits: debits,
    totalCredits: credits,
    closingBalance: round2(closing),
    computedBalance: computed,
    balanceDifference: difference,
    balanced: Math.abs(difference) < 0.01,
  };
}

/** Aggregate a payment batch summary grouped by currency. */
export function summarizePaymentBatch(
  payments: PaymentInstructionView[],
): BatchSummary {
  const byCurrency: Record<string, { count: number; total: number }> = {};
  let totalAmount = 0;
  for (const p of payments) {
    totalAmount = round2(totalAmount + p.amount);
    const bucket = byCurrency[p.currency] || { count: 0, total: 0 };
    bucket.count += 1;
    bucket.total = round2(bucket.total + p.amount);
    byCurrency[p.currency] = bucket;
  }
  return {
    paymentCount: payments.length,
    totalAmount: round2(totalAmount),
    byCurrency,
  };
}

/**
 * Score a statement transaction against a payment instruction for auto-matching.
 * Higher score = better match. Matches on amount (exact/within tolerance) and
 * proximity of dates, plus weak counterparty-name containment.
 */
export function scoreReconciliationMatch(
  statement: StatementTxnView,
  payment: PaymentInstructionView,
  amountTolerance: number,
  maxDateDiffDays: number,
): ReconciliationCandidate | null {
  const amountDiff = Math.abs(statement.amount - payment.amount);
  if (amountDiff > amountTolerance) return null;

  const dateDiffDays = Math.abs(
    (statement.transactionDate.getTime() - payment.valueDate.getTime()) /
      (1000 * 60 * 60 * 24),
  );
  if (dateDiffDays > maxDateDiffDays) return null;

  let score = 100;
  score -= amountDiff * 10;
  score -= dateDiffDays * 5;

  let reason = 'Amount and date match';
  if (statement.counterpartyName && payment.beneficiaryName) {
    const s = statement.counterpartyName.toLowerCase();
    const p = payment.beneficiaryName.toLowerCase();
    if (s.includes(p) || p.includes(s)) {
      score += 10;
      reason += '; counterparty name contains match';
    } else {
      score -= 15;
      reason += '; counterparty name mismatch';
    }
  }

  score = Math.max(0, Math.min(100, round2(score)));
  return {
    statementTransactionId: statement.id,
    paymentInstructionId: payment.id,
    amount: payment.amount,
    dateDiffDays: Math.round(dateDiffDays),
    score,
    reason,
  };
}

/** Auto-match statement transactions to payment instructions greedily by score. */
export function autoReconcile(
  statements: StatementTxnView[],
  payments: PaymentInstructionView[],
  options: {
    amountTolerance?: number;
    maxDateDiffDays?: number;
    minScore?: number;
  } = {},
): {
  matches: ReconciliationCandidate[];
  unmatchedStatements: StatementTxnView[];
  unmatchedPayments: PaymentInstructionView[];
} {
  const amountTolerance = options.amountTolerance ?? 0.01;
  const maxDateDiffDays = options.maxDateDiffDays ?? 3;
  const minScore = options.minScore ?? 70;

  const candidates: ReconciliationCandidate[] = [];
  for (const stmt of statements) {
    for (const pay of payments) {
      const c = scoreReconciliationMatch(stmt, pay, amountTolerance, maxDateDiffDays);
      if (c && c.score >= minScore) candidates.push(c);
    }
  }

  candidates.sort((a, b) => b.score - a.score || b.amount - a.amount);

  const matchedStatements = new Set<string>();
  const matchedPayments = new Set<string>();
  const matches: ReconciliationCandidate[] = [];

  for (const c of candidates) {
    if (matchedStatements.has(c.statementTransactionId)) continue;
    if (matchedPayments.has(c.paymentInstructionId)) continue;
    matchedStatements.add(c.statementTransactionId);
    matchedPayments.add(c.paymentInstructionId);
    matches.push(c);
  }

  const unmatchedStatements = statements.filter(
    (s) => !matchedStatements.has(s.id),
  );
  const unmatchedPayments = payments.filter((p) => !matchedPayments.has(p.id));

  return { matches, unmatchedStatements, unmatchedPayments };
}

export { round2, rollForwardBalance, summarizePaymentBatch, autoReconcile, scoreReconciliationMatch };
