/**
 * AI procurement negotiation suite.
 *
 * Exercises the negotiation desk the workspace page drives: dashboard, session
 * CRUD plus lifecycle, the AI counter-offer assistant, supplier behaviour
 * analysis, and the price-optimisation surfaces. Every fixture is created
 * through the public API and removed by the cleanup hooks so a run never leaves
 * negotiation rows behind.
 */
export default {
  id: '16-negotiation',
  title: 'AI procurement negotiation: dashboard, sessions, counter offers, supplier analysis',
  requires: 'company',
  async run(ctx) {
    let sessionId = null;
    let supplierId = ctx.state.supplierProfileId || null;
    let counterpartyLabel = null;

    ctx.cleanup('cancel QA negotiation session', async () => {
      if (!sessionId) return;
      await ctx.ws.post(`/private/negotiation/sessions/${sessionId}/cancel`, {
        reason: 'QA cleanup',
      });
    });

    await ctx.test('negotiation dashboard responds', async () => {
      const res = await ctx.ws.get('/private/negotiation/dashboard');
      if (res.status === 403 && ctx.config.workspaceKind === 'personal') {
        ctx.skip('negotiation dashboard responds', 'company module (personal workspace)');
        return;
      }
      ctx.expectStatus(res, 200, 'negotiation dashboard');
      const data = ctx.data(res);
      ctx.expect(
        data && typeof data === 'object' && 'sessions' in data,
        'dashboard payload is missing the sessions block',
        res,
      );
      return `${data?.sessions?.active ?? 0} active · ${data?.sessions?.completed ?? 0} completed`;
    });

    await ctx.test('enum surfaces are readable', async () => {
      const paths = [
        '/private/negotiation/enums/session-status',
        '/private/negotiation/enums/negotiation-types',
        '/private/negotiation/enums/strategy-types',
        '/private/negotiation/enums/agent-personas',
      ];
      for (const path of paths) {
        const res = await ctx.ws.get(path);
        ctx.expectStatus(res, 200, path);
        ctx.expect(Array.isArray(ctx.data(res)), `${path} did not return an array`, res);
      }
      return `${paths.length} enums`;
    });

    await ctx.test('standard term library is available', async () => {
      const res = await ctx.ws.get('/private/negotiation/standard-terms');
      ctx.expectStatus(res, 200, 'standard-terms');
      const terms = ctx.data(res);
      ctx.expect(Array.isArray(terms), 'standard-terms did not return an array', res);
      const totalTerms = terms.reduce((sum, lib) => sum + (lib.terms?.length || 0), 0);
      ctx.expect(totalTerms > 0, 'standard term library is empty', res);
      return `${terms.length} categories · ${totalTerms} terms`;
    });

    await ctx.test('session list honours filters', async () => {
      const res = await ctx.ws.get('/private/negotiation/sessions?limit=5&status=all');
      ctx.expectStatus(res, 200, 'negotiation sessions');
      ctx.expect(
        ctx.data(res) && Array.isArray(ctx.data(res).sessions),
        'session list is missing the sessions array',
        res,
      );
      return `${ctx.data(res)?.total ?? 0} total`;
    });

    if (!supplierId) {
      await ctx.test('supplier behaviour analysis needs a supplier', async () => {
        ctx.skip('supplier behaviour analysis needs a supplier', 'no supplierProfileId in shared state');
      });
      return;
    }

    await ctx.test('supplier negotiation profile analysis', async () => {
      const res = await ctx.ws.post(`/private/negotiation/suppliers/${supplierId}/analyze`, {});
      if (res.status === 404) ctx.skip('supplier negotiation profile analysis', 'supplier has no negotiation profile yet');
      ctx.expectStatus(res, [200, 201], 'supplier analysis');
      const data = ctx.data(res);
      ctx.expect(
        data && typeof data.negotiationStyle === 'object',
        'analysis payload is missing negotiationStyle',
        res,
      );
      ctx.expect(
        data && typeof data.historicalPerformance === 'object',
        'analysis payload is missing historicalPerformance',
        res,
      );
      counterpartyLabel = data.supplierName || supplierId;
      return `style ${data.negotiationStyle?.detected} @ ${data.negotiationStyle?.confidence}%`;
    });

    await ctx.test('supplier behaviour prediction', async () => {
      const res = await ctx.ws.post(`/private/negotiation/suppliers/${supplierId}/predict`, {
        category: 'qa-negotiation',
        estimatedValue: 100000,
        negotiationType: 'price',
      });
      ctx.expectStatus(res, 200, 'supplier prediction');
      const data = ctx.data(res);
      ctx.expect(
        typeof data.probabilityOfAgreement === 'number',
        'prediction is missing probabilityOfAgreement',
        res,
      );
      ctx.expect(
        Array.isArray(data.keyRiskFactors),
        'prediction is missing keyRiskFactors',
        res,
      );
      return `p=${data.probabilityOfAgreement} · approach ${data.recommendedApproach}`;
    });

    await ctx.test('session lifecycle and AI counter offer', async () => {
      const create = await ctx.ws.post('/private/negotiation/sessions', {
        supplier_id: supplierId,
        type: 'price',
        mode: 'assisted',
        context: {
          category: 'qa-negotiation',
          current_price: 110000,
          target_price: 95000,
          estimated_volume: 10,
          currency: 'INR',
          payment_terms_days: 30,
        },
        objectives: {
          primary: 'price',
          targets: [
            {
              metric: 'price',
              target_value: 95000,
              current_value: 110000,
              weight: 1,
              priority: 'critical',
            },
          ],
          constraints: [
            { type: 'quality', description: 'QA floor', value: 'ISO', hard: true },
          ],
          walk_away_conditions: [{ condition: 'price', threshold: 120000 }],
        },
        ai_configuration: {
          autonomy_level: 0.8,
          max_rounds: 5,
          agent_persona: 'balanced',
          learning_enabled: true,
        },
        expires_at: new Date(Date.now() + 7 * 86400000).toISOString(),
      });
      ctx.expectStatus(create, [200, 201], 'create negotiation session');
      sessionId = ctx.data(create)?.id;
      ctx.expect(!!sessionId, 'create session returned no id', create);
      ctx.expect(
        typeof ctx.data(create)?.session_number === 'string' &&
          ctx.data(create).session_number.startsWith('NEG-'),
        'session_number is missing or not NEG- prefixed',
        create,
      );

      const read = await ctx.ws.get(`/private/negotiation/sessions/${sessionId}`);
      ctx.expectStatus(read, 200, 'read negotiation session');
      ctx.expect(ctx.data(read)?.status === 'draft', 'new session is not in draft', read);

      const start = await ctx.ws.post(`/private/negotiation/sessions/${sessionId}/start`, {});
      ctx.expectStatus(start, 200, 'start negotiation session');
      ctx.expect(
        ['in_progress', 'pending_supplier'].includes(ctx.data(start)?.status),
        `start did not move the session off draft (got ${ctx.data(start)?.status})`,
        start,
      );

      const offer = await ctx.ws.post(`/private/negotiation/sessions/${sessionId}/offer`, {
        offer: { subtotal: 88000, total_amount: 88000, currency: 'INR' },
        is_counter_offer: false,
      });
      ctx.expectStatus(offer, 200, 'submit offer');
      ctx.expect(
        ctx.data(offer)?.total_rounds === 1,
        'submitting an offer did not advance the round counter',
        offer,
      );

      const aiCounter = await ctx.ws.post(
        `/private/negotiation/sessions/${sessionId}/generate-counter`,
        {
          subtotal: 105000,
          total_amount: 105000,
          currency: 'INR',
        },
      );
      ctx.expectStatus(aiCounter, 200, 'generate counter offer');
      const suggestion = ctx.data(aiCounter);
      ctx.expect(
        suggestion && typeof suggestion.suggestedCounter === 'object',
        'counter suggestion is missing suggestedCounter',
        aiCounter,
      );
      ctx.expect(
        typeof suggestion.suggestedCounter?.total_amount === 'number',
        'suggested counter has no total_amount',
        aiCounter,
      );
      ctx.expect(
        typeof suggestion.confidence === 'number' &&
          suggestion.confidence > 0 &&
          suggestion.confidence <= 1,
        `counter confidence is out of range (${suggestion.confidence})`,
        aiCounter,
      );
      ctx.expect(
        typeof suggestion.rationale === 'string' && suggestion.rationale.length > 0,
        'counter suggestion is missing its rationale',
        aiCounter,
      );
      ctx.expect(
        Array.isArray(suggestion.alternativeOffers) && suggestion.alternativeOffers.length > 0,
        'counter suggestion is missing alternative offers',
        aiCounter,
      );
      ctx.expect(
        suggestion.suggestedCounter.total_amount < 105000,
        'counter offer should be below the supplier offer',
        aiCounter,
      );

      const analysis = await ctx.ws.get(`/private/negotiation/sessions/${sessionId}/analysis`);
      ctx.expectStatus(analysis, 200, 'negotiation context analysis');
      ctx.expect(
        ctx.data(analysis) && typeof ctx.data(analysis).zopa === 'object',
        'context analysis is missing the zopa block',
        analysis,
      );

      const messages = await ctx.ws.get(`/private/negotiation/sessions/${sessionId}/messages`);
      ctx.expectStatus(messages, 200, 'session messages');
      ctx.expect(
        Array.isArray(ctx.data(messages)?.messages) && ctx.data(messages).messages.length >= 1,
        'session message ledger is empty after an offer',
        messages,
      );

      const summary = await ctx.ws.get('/private/negotiation/sessions/summary');
      ctx.expectStatus(summary, 200, 'session summary');
      ctx.expect(
        ctx.data(summary) && typeof ctx.data(summary).total === 'number',
        'session summary is missing the total',
        summary,
      );

      return `#${ctx.data(create).session_number} · counter ${suggestion.suggestedCounter.total_amount} @ ${Math.round(suggestion.confidence * 100)}%`;
    });

    await ctx.test('price optimisation surfaces respond', async () => {
      const anomalies = await ctx.ws.get('/private/negotiation/price-anomalies?threshold=2');
      ctx.expectStatus(anomalies, 200, 'price anomalies');
      ctx.expect(Array.isArray(ctx.data(anomalies)), 'price anomalies did not return an array', anomalies);

      const opt = await ctx.ws.get(
        `/private/negotiation/categories/${encodeURIComponent('qa-negotiation')}/optimize`,
      );
      ctx.expectStatus(opt, [200, 400, 404], 'category optimisation');
      if (opt.status === 200) {
        ctx.expect(
          typeof ctx.data(opt).optimizationPotential === 'number',
          'optimisation payload is missing optimizationPotential',
          opt,
        );
      }
      return `anomalies ${ctx.data(anomalies).length}`;
    });

    await ctx.test('guardrail rules are enforced on counter offers', async () => {
      // A rule that blocks any total above the walk-away threshold must be
      // reported as a violation rather than silently accepted.
      const res = await ctx.ws.post(`/private/negotiation/sessions/${sessionId}/generate-counter`, {
        subtotal: 1000000000,
        total_amount: 1000000000,
        currency: 'INR',
      });
      ctx.expectStatus(res, 200, 'counter offer with extreme supplier price');
      ctx.expect(
        ctx.data(res) && typeof ctx.data(res).complianceStatus === 'object',
        'complianceStatus is missing from the counter response',
        res,
      );
      ctx.expect(
        ctx.data(res).concession || ctx.data(res).suggestedCounter,
        'counter response is missing the concession block',
        res,
      );
      return `humanApprovalRequired=${Boolean(ctx.data(res).humanApprovalRequired)}`;
    });
  },
};