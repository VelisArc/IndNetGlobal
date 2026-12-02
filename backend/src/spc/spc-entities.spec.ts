import 'reflect-metadata';
import { DataSource } from 'typeorm';
import {
  SpcCapabilityStudy,
  SpcControlChart,
  SpcGaugeRrStudy,
  SpcObservation,
  SpcViolation,
} from './entities';

describe('SPC entity metadata', () => {
  it('synchronizes on SQLite and round-trips a chart', async () => {
    const ds = new DataSource({
      type: 'better-sqlite3',
      database: ':memory:',
      entities: [
        SpcControlChart,
        SpcObservation,
        SpcViolation,
        SpcCapabilityStudy,
        SpcGaugeRrStudy,
      ],
      synchronize: true,
      logging: false,
    });
    await ds.initialize();
    try {
      const tables = await ds.query(
        "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'spc%'",
      );
      const names = tables.map((row: any) => row.name).sort();
      expect(names).toEqual([
        'spc_capability_studies',
        'spc_control_charts',
        'spc_gauge_rr_studies',
        'spc_observations',
        'spc_violations',
      ]);

      const repo = ds.getRepository(SpcControlChart);
      await repo.save(
        repo.create({
          organization_id: 'org-1',
          chart_code: 'SPC-DIA-001',
          title: 'Bore diameter',
          chart_type: 'i_mr',
          process_name: 'Turning',
          sku: 'SHAFT-1',
          characteristic: 'Bore',
          unit: 'mm',
          subgroup_size: 1,
          status: 'active',
          lower_spec_limit: 9.9,
          upper_spec_limit: 10.1,
          target_value: 10,
          center_line: null,
          upper_control_limit: null,
          lower_control_limit: null,
          process_sigma: null,
          observation_count: 0,
          violation_count: 0,
          enabled_rules: ['rule_1', 'rule_2'],
          notes: '',
          owner_id: null,
          owner_name: 'Tester',
          last_analyzed_at: null,
          version: 1,
        }),
      );
      const loaded = await repo.findOne({
        where: { chart_code: 'SPC-DIA-001' },
      });
      expect(loaded).not.toBeNull();
      expect(loaded!.enabled_rules).toEqual(['rule_1', 'rule_2']);
      expect(Number(loaded!.lower_spec_limit)).toBeCloseTo(9.9, 4);
      expect(loaded!.status).toBe('active');
    } finally {
      await ds.destroy();
    }
  });
});
