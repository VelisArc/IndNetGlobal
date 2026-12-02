import {
  buildEliminations,
  consolidate,
  effectiveOwnership,
  matchIntercompany,
  resolveRate,
  round4,
  summarizeTrialBalance,
} from './consolidation-math.util';

const entity = (overrides: Record<string, any> = {}): any => ({
  id: 'e1',
  code: 'E1',
  name: 'Entity One',
  parent_id: null,
  ownership_pct: 100,
  consolidation_method: 'full',
  functional_currency: 'INR',
  status: 'active',
  ...overrides,
});

const line = (
  account_type: any,
  debit = 0,
  credit = 0,
  account_code = `${account_type}-1`,
) => ({
  account_code,
  account_name: account_code,
  account_type,
  debit,
  credit,
});

const balancedBook = () => [
  line('asset', 1000, 0, '1000'),
  line('liability', 0, 200, '2000'),
  line('equity', 0, 600, '3000'),
  line('revenue', 0, 500, '4000'),
  line('expense', 300, 0, '5000'),
];

describe('consolidation math', () => {
  describe('summarizeTrialBalance', () => {
    it('sums debits/credits and signed account classes', () => {
      const result = summarizeTrialBalance(balancedBook());
      expect(result.total_debit).toBe(1300);
      expect(result.total_credit).toBe(1300);
      expect(result.difference).toBe(0);
      expect(result.balanced).toBe(true);
      expect(result.by_type.asset).toBe(1000);
      expect(result.by_type.liability).toBe(200);
      expect(result.by_type.equity).toBe(600);
      expect(result.by_type.revenue).toBe(500);
      expect(result.by_type.expense).toBe(300);
      expect(result.line_count).toBe(5);
    });

    it('reports an unbalanced book instead of hiding the difference', () => {
      const result = summarizeTrialBalance([
        line('asset', 100, 0),
        line('equity', 0, 90),
      ]);
      expect(result.difference).toBe(10);
      expect(result.balanced).toBe(false);
    });

    it('ignores negative and non-finite inputs', () => {
      const result = summarizeTrialBalance([
        line('asset', -50, 0),
        line('asset', Number.NaN, 0),
        line('asset', 25, 0),
        line('equity', 0, 25),
      ]);
      expect(result.total_debit).toBe(25);
      expect(result.balanced).toBe(true);
    });
  });

  describe('resolveRate', () => {
    const rates = [
      { from_currency: 'EUR', to_currency: 'USD', rate_type: 'closing' as const, rate: 1.2 },
      { from_currency: 'USD', to_currency: 'INR', rate_type: 'closing' as const, rate: 80 },
      { from_currency: 'EUR', to_currency: 'INR', rate_type: 'average' as const, rate: 90 },
    ];

    it('returns one for the same currency', () => {
      expect(resolveRate(rates, 'EUR', 'EUR', 'closing')).toBe(1);
    });

    it('uses a direct pair', () => {
      expect(resolveRate(rates, 'EUR', 'USD', 'closing')).toBe(1.2);
    });

    it('inverts a stored pair', () => {
      expect(resolveRate(rates, 'INR', 'USD', 'closing')).toBe(round4(1 / 80));
    });

    it('builds a USD cross rate', () => {
      expect(resolveRate(rates, 'EUR', 'INR', 'closing')).toBe(96);
    });

    it('returns null when no path exists', () => {
      expect(resolveRate(rates, 'EUR', 'INR', 'historical')).toBeNull();
      expect(resolveRate(rates, 'GBP', 'INR', 'closing')).toBeNull();
    });
  });

  describe('effectiveOwnership', () => {
    it('treats a root entity as wholly owned', () => {
      expect(effectiveOwnership('root', [entity({ id: 'root' })]).pct).toBe(100);
    });

    it('multiplies direct stakes through the chain', () => {
      const entities = [
        entity({ id: 'root', ownership_pct: 100 }),
        entity({ id: 'mid', parent_id: 'root', ownership_pct: 80 }),
        entity({ id: 'leaf', parent_id: 'mid', ownership_pct: 50 }),
      ];
      expect(effectiveOwnership('leaf', entities).pct).toBe(40);
    });

    it('returns zero for a cycle instead of a guessed stake', () => {
      const entities = [
        entity({ id: 'a', parent_id: 'b', ownership_pct: 100 }),
        entity({ id: 'b', parent_id: 'a', ownership_pct: 100 }),
      ];
      const result = effectiveOwnership('a', entities);
      expect(result.pct).toBe(0);
      expect(result.cycle).toBe(true);
    });
  });

  describe('matchIntercompany', () => {
    const tx = (overrides: Record<string, any> = {}) => ({
      id: 't1',
      from_entity_id: 'a',
      to_entity_id: 'b',
      period: '2026-11',
      currency: 'INR',
      amount: 100,
      doc_type: 'invoice',
      reference: 'IC-1',
      ...overrides,
    });

    it('pairs opposite legs with the same reference and amount', () => {
      const result = matchIntercompany([
        tx(),
        tx({ id: 't2', from_entity_id: 'b', to_entity_id: 'a' }),
      ]);
      expect(result.pairs).toHaveLength(1);
      expect(result.pairs[0].amount).toBe(100);
      expect(result.unmatched).toHaveLength(0);
    });

    it('rejects legs outside the tolerance', () => {
      const result = matchIntercompany([
        tx(),
        tx({ id: 't2', from_entity_id: 'b', to_entity_id: 'a', amount: 101 }),
      ]);
      expect(result.pairs).toHaveLength(0);
      expect(result.unmatched).toHaveLength(2);
    });

    it('prefers a reference match over a closer amount', () => {
      const result = matchIntercompany(
        [
          tx({ id: 'a1', amount: 100, reference: 'R-1' }),
          tx({
            id: 'b1',
            from_entity_id: 'b',
            to_entity_id: 'a',
            amount: 99.5,
            reference: 'R-2',
          }),
          tx({
            id: 'b2',
            from_entity_id: 'b',
            to_entity_id: 'a',
            amount: 100,
            reference: 'R-1',
          }),
        ],
        1,
      );
      expect(result.pairs).toHaveLength(1);
      expect(result.pairs[0].b.id).toBe('b2');
      expect(result.pairs[0].reference_match).toBe(true);
    });

    it('never matches the same leg twice', () => {
      const result = matchIntercompany([
        tx({ id: 'a1' }),
        tx({ id: 'a2' }),
        tx({ id: 'b1', from_entity_id: 'b', to_entity_id: 'a' }),
      ]);
      expect(result.pairs).toHaveLength(1);
      expect(result.unmatched).toHaveLength(1);
    });
  });

  describe('buildEliminations', () => {
    it('eliminates both the balance and P&L for invoice legs', () => {
      const match = matchIntercompany([
        {
          id: 'a',
          from_entity_id: 'a',
          to_entity_id: 'b',
          period: '2026-11',
          currency: 'INR',
          amount: 100,
          doc_type: 'invoice',
          reference: 'R',
        },
        {
          id: 'b',
          from_entity_id: 'b',
          to_entity_id: 'a',
          period: '2026-11',
          currency: 'INR',
          amount: 100,
          doc_type: 'invoice',
          reference: 'R',
        },
      ]);
      const eliminations = buildEliminations(match.pairs);
      expect(eliminations.map((item) => item.kind)).toEqual([
        'intercompany_balance',
        'intercompany_pl',
      ]);
    });

    it('only eliminates the balance for a loan', () => {
      const match = matchIntercompany([
        {
          id: 'a',
          from_entity_id: 'a',
          to_entity_id: 'b',
          period: '2026-11',
          currency: 'INR',
          amount: 100,
          doc_type: 'loan',
          reference: 'L',
        },
        {
          id: 'b',
          from_entity_id: 'b',
          to_entity_id: 'a',
          period: '2026-11',
          currency: 'INR',
          amount: 100,
          doc_type: 'loan',
          reference: 'L',
        },
      ]);
      expect(buildEliminations(match.pairs)).toHaveLength(1);
    });
  });

  describe('consolidate', () => {
    it('consolidates a balanced single-currency entity', () => {
      const result = consolidate({
        period: '2026-11',
        base_currency: 'INR',
        entities: [entity()],
        trial_balances: [{ entity_id: 'e1', currency: 'INR', lines: balancedBook() }],
        rates: [],
      });
      expect(result.consolidated.revenue).toBe(500);
      expect(result.consolidated.expenses).toBe(300);
      expect(result.consolidated.net_income).toBe(200);
      expect(result.consolidated.assets).toBe(1000);
      expect(result.consolidated.liabilities).toBe(200);
      expect(result.consolidated.total_equity).toBe(800);
      expect(result.consolidated.balance_check).toBe(0);
      expect(result.consolidated.balanced).toBe(true);
    });

    it('translates P&L at average and the balance sheet at closing', () => {
      const result = consolidate({
        period: '2026-11',
        base_currency: 'USD',
        entities: [entity({ functional_currency: 'EUR' })],
        trial_balances: [{ entity_id: 'e1', currency: 'EUR', lines: balancedBook() }],
        rates: [
          { from_currency: 'EUR', to_currency: 'USD', rate_type: 'closing', rate: 1.2 },
          { from_currency: 'EUR', to_currency: 'USD', rate_type: 'average', rate: 1.1 },
          { from_currency: 'EUR', to_currency: 'USD', rate_type: 'historical', rate: 1.2 },
        ],
      });
      expect(result.consolidated.assets).toBe(1200);
      expect(result.consolidated.liabilities).toBe(240);
      expect(result.consolidated.revenue).toBe(550);
      expect(result.consolidated.expenses).toBe(330);
      expect(result.consolidated.net_income).toBe(220);
      expect(result.consolidated.translation_reserve).toBe(20);
      expect(result.consolidated.balance_check).toBe(0);
    });

    it('carves minority interest out of a partially owned subsidiary', () => {
      const result = consolidate({
        period: '2026-11',
        base_currency: 'INR',
        entities: [
          entity({ id: 'root' }),
          entity({ id: 'sub', parent_id: 'root', ownership_pct: 80 }),
        ],
        trial_balances: [{ entity_id: 'sub', currency: 'INR', lines: balancedBook() }],
        rates: [],
      });
      expect(result.consolidated.minority_interest).toBe(160);
      expect(result.consolidated.total_equity).toBe(800);
      expect(result.consolidated.equity_parent).toBe(640);
      expect(result.consolidated.balance_check).toBe(0);
    });

    it('proportionately consolidates a joint venture', () => {
      const result = consolidate({
        period: '2026-11',
        base_currency: 'INR',
        entities: [
          entity({ id: 'jv', ownership_pct: 50, consolidation_method: 'proportionate' }),
        ],
        trial_balances: [{ entity_id: 'jv', currency: 'INR', lines: balancedBook() }],
        rates: [],
      });
      expect(result.consolidated.assets).toBe(500);
      expect(result.consolidated.liabilities).toBe(100);
      expect(result.consolidated.revenue).toBe(250);
      expect(result.consolidated.net_income).toBe(100);
      expect(result.consolidated.balance_check).toBe(0);
    });

    it('excludes equity-method entities from line-by-line totals', () => {
      const result = consolidate({
        period: '2026-11',
        base_currency: 'INR',
        entities: [entity({ consolidation_method: 'equity' })],
        trial_balances: [{ entity_id: 'e1', currency: 'INR', lines: balancedBook() }],
        rates: [],
      });
      expect(result.consolidated.assets).toBe(0);
      expect(result.warnings.join(' ')).toContain('equity method');
    });

    it('eliminates matched intercompany balances and P&L', () => {
      const result = consolidate({
        period: '2026-11',
        base_currency: 'INR',
        entities: [entity({ id: 'a', code: 'A' }), entity({ id: 'b', code: 'B' })],
        trial_balances: [
          {
            entity_id: 'a',
            currency: 'INR',
            lines: [line('asset', 100, 0, 'IC-AR'), line('revenue', 0, 100, 'IC-REV')],
          },
          {
            entity_id: 'b',
            currency: 'INR',
            lines: [line('liability', 0, 100, 'IC-AP'), line('expense', 100, 0, 'IC-EXP')],
          },
        ],
        rates: [],
        intercompany: [
          {
            id: 'a1',
            from_entity_id: 'a',
            to_entity_id: 'b',
            period: '2026-11',
            currency: 'INR',
            amount: 100,
            doc_type: 'invoice',
            reference: 'IC-1',
          },
          {
            id: 'b1',
            from_entity_id: 'b',
            to_entity_id: 'a',
            period: '2026-11',
            currency: 'INR',
            amount: 100,
            doc_type: 'invoice',
            reference: 'IC-1',
          },
        ],
      });
      expect(result.consolidated.assets).toBe(0);
      expect(result.consolidated.liabilities).toBe(0);
      expect(result.consolidated.revenue).toBe(0);
      expect(result.consolidated.expenses).toBe(0);
      expect(result.consolidated.balance_check).toBe(0);
      expect(result.eliminations).toHaveLength(2);
    });

    it('warns about unmatched intercompany legs', () => {
      const result = consolidate({
        period: '2026-11',
        base_currency: 'INR',
        entities: [entity()],
        trial_balances: [{ entity_id: 'e1', currency: 'INR', lines: balancedBook() }],
        rates: [],
        intercompany: [
          {
            id: 'a1',
            from_entity_id: 'e1',
            to_entity_id: 'other',
            period: '2026-11',
            currency: 'INR',
            amount: 100,
            doc_type: 'invoice',
            reference: 'IC-1',
          },
        ],
      });
      expect(result.unmatched_transactions).toBe(1);
      expect(result.warnings.join(' ')).toContain('Unmatched intercompany');
    });

    it('flags missing rates and excludes affected lines', () => {
      const result = consolidate({
        period: '2026-11',
        base_currency: 'USD',
        entities: [entity({ functional_currency: 'EUR' })],
        trial_balances: [{ entity_id: 'e1', currency: 'EUR', lines: balancedBook() }],
        rates: [],
      });
      expect(result.consolidated.assets).toBe(0);
      expect(result.warnings.join(' ')).toContain('Missing closing rate');
      expect(result.consolidated.balanced).toBe(true);
    });

    it('applies manual eliminations and reports a one-sided imbalance', () => {
      const result = consolidate({
        period: '2026-11',
        base_currency: 'INR',
        entities: [entity()],
        trial_balances: [{ entity_id: 'e1', currency: 'INR', lines: balancedBook() }],
        rates: [],
        manual_eliminations: [
          {
            kind: 'manual',
            account_type: 'asset',
            amount: 50,
            description: 'Eliminate investment in subsidiary',
          },
        ],
      });
      expect(result.consolidated.assets).toBe(950);
      expect(result.consolidated.balance_check).toBe(-50);
      expect(result.consolidated.balanced).toBe(false);
      expect(result.warnings.join(' ')).toContain('out of balance');
    });

    it('warns when an unbalanced trial balance is supplied', () => {
      const result = consolidate({
        period: '2026-11',
        base_currency: 'INR',
        entities: [entity()],
        trial_balances: [
          {
            entity_id: 'e1',
            currency: 'INR',
            lines: [line('asset', 100, 0), line('equity', 0, 90)],
          },
        ],
        rates: [],
      });
      expect(result.warnings.join(' ')).toContain('out of balance by 10');
    });

    it('detects a hierarchy cycle and excludes the entity', () => {
      const result = consolidate({
        period: '2026-11',
        base_currency: 'INR',
        entities: [
          entity({ id: 'a', parent_id: 'b' }),
          entity({ id: 'b', parent_id: 'a' }),
        ],
        trial_balances: [{ entity_id: 'a', currency: 'INR', lines: balancedBook() }],
        rates: [],
      });
      expect(result.warnings.join(' ')).toContain('cycle');
      expect(result.consolidated.assets).toBe(0);
    });
  });
});
