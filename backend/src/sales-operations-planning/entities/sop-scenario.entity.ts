import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const SCENARIO_STATUSES = ['draft', 'evaluated', 'archived'] as const;
export type ScenarioStatus = (typeof SCENARIO_STATUSES)[number];

export interface ScenarioResults {
  demand: number;
  supply: number;
  gap: number;
  coverage_days: number;
  revenue_impact: number;
  service_level: number;
  computed_at?: string;
}

@Entity('sop_scenario')
@Check('CHK_sop_scenario_status', "status IN ('draft','evaluated','archived')")
@Index('IDX_sop_scenario_org_cycle', ['organization_id', 'cycle_id', 'status'])
export class SopScenario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  cycle_id: string;

  @Column({ length: 160 })
  name: string;

  @Column({ type: 'float', default: 1 })
  demand_multiplier: number;

  @Column({ type: 'float', default: 1 })
  supply_multiplier: number;

  @Column({ type: 'float', default: 0 })
  lead_time_delta_days: number;

  @Column({ type: 'float', default: 1 })
  price_multiplier: number;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: ScenarioStatus;

  @Column({ type: 'simple-json', default: '{}' })
  results_json: ScenarioResults;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
