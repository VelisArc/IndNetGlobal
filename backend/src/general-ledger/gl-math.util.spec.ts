import { describe, expect, it } from '@jest/globals';
import {
  buildTrialBalanceLine,
  buildTrialBalanceSummary,
  groupByAccountType,
  isBalanced,
  round2,
  signedBalance,
  sumAmounts,
} from './gl-math.util';

describe('gl-math', () => {
  describe('round2', () => {
    it('rounds to two decimals', () => {
      expect(round2(10.005)).toBe(10);
      expect(round2(10.006)).toBe(10.01);
      expect(round2(-3.456)).toBe(-3.46);
    });
  });

  describe('sumAmounts', () => {
    it('sums numeric amounts and ignores non-numeric', () => {
      expect(sumAmounts([10, 20, 30])).toBe(60);
      expect(sumAmounts([10, 'x', 30, null, undefined])).toBe(40);
      expect(sumAmounts([])).toBe(0);
    });
  });

  describe('isBalanced', () => {
    it('returns true when debits equal credits within tolerance', () => {
      expect(isBalanced(100, 100)).toBe(true);
      expect(isBalanced(100.005, 100)).toBe(true);
    });
    it('returns false when out of balance', () => {
      expect(isBalanced(100, 90)).toBe(false);
    });
  });

  describe('signedBalance', () => {
    it('computes debit-normal balance', () => {
      expect(signedBalance(100, 30, 50, 'debit')).toBe(120);
    });
    it('computes credit-normal balance', () => {
      expect(signedBalance(30, 100, 50, 'credit')).toBe(120);
    });
  });

  describe('buildTrialBalanceLine', () => {
    it('builds a debit-normal account line', () => {
      const line = buildTrialBalanceLine({
        accountId: 'a1',
        accountCode: '1100',
        accountName: 'Cash',
        accountType: 'asset',
        normalBalance: 'debit',
        openingBalance: 1000,
        debitTurnover: 500,
        creditTurnover: 200,
      });
      expect(line.accountCode).toBe('1100');
      expect(line.balance).toBe(1300);
      expect(line.balanceSide).toBe('debit');
      expect(line.closingDebit).toBe(1300);
      expect(line.closingCredit).toBe(0);
    });

    it('builds a credit-normal account line', () => {
      const line = buildTrialBalanceLine({
        accountId: 'a2',
        accountCode: '2100',
        accountName: 'Payable',
        accountType: 'liability',
        normalBalance: 'credit',
        openingBalance: 1000,
        debitTurnover: 200,
        creditTurnover: 500,
      });
      expect(line.balance).toBe(1300);
      expect(line.balanceSide).toBe('credit');
    });
  });

  describe('buildTrialBalanceSummary', () => {
    it('detects balanced and out-of-balance trial balances', () => {
      const balanced = buildTrialBalanceSummary([
        {
          accountId: 'a1', accountCode: '1100', accountName: 'Cash',
          accountType: 'asset', normalBalance: 'debit',
          openingDebit: 100, openingCredit: 0,
          debitTurnover: 100, creditTurnover: 0,
          closingDebit: 200, closingCredit: 0,
          balance: 200, balanceSide: 'debit',
        },
        {
          accountId: 'a2', accountCode: '2100', accountName: 'Payable',
          accountType: 'liability', normalBalance: 'credit',
          openingDebit: 0, openingCredit: 100,
          debitTurnover: 0, creditTurnover: 100,
          closingDebit: 0, closingCredit: 200,
          balance: 200, balanceSide: 'credit',
        },
      ]);
      expect(balanced.balanced).toBe(true);
      expect(balanced.totalDebit).toBe(200);
      expect(balanced.totalCredit).toBe(200);
      expect(balanced.outOfBalance).toBe(0);

      const unbalanced = buildTrialBalanceSummary([
        {
          accountId: 'a1', accountCode: '1100', accountName: 'Cash',
          accountType: 'asset', normalBalance: 'debit',
          openingDebit: 100, openingCredit: 0,
          debitTurnover: 100, creditTurnover: 0,
          closingDebit: 200, closingCredit: 0,
          balance: 200, balanceSide: 'debit',
        },
      ]);
      expect(unbalanced.balanced).toBe(false);
      expect(unbalanced.outOfBalance).toBe(200);
    });
  });

  describe('groupByAccountType', () => {
    it('groups lines by account type and sums balances', () => {
      const groups = groupByAccountType([
        {
          accountId: 'a1', accountCode: '1100', accountName: 'Cash',
          accountType: 'asset', normalBalance: 'debit',
          openingDebit: 0, openingCredit: 0,
          debitTurnover: 500, creditTurnover: 100,
          closingDebit: 400, closingCredit: 0,
          balance: 400, balanceSide: 'debit',
        },
        {
          accountId: 'a2', accountCode: '1200', accountName: 'Bank',
          accountType: 'asset', normalBalance: 'debit',
          openingDebit: 0, openingCredit: 0,
          debitTurnover: 300, creditTurnover: 0,
          closingDebit: 300, closingCredit: 0,
          balance: 300, balanceSide: 'debit',
        },
      ]);
      expect(groups.length).toBe(1);
      expect(groups[0].type).toBe('asset');
      expect(groups[0].closingDebit).toBe(700);
      expect(groups[0].balance).toBe(700);
    });
  });
});
