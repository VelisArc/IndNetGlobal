import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const COLD_CHAIN_ALERT_SEVERITY = ['info', 'warning', 'critical'] as const;
export type ColdChainAlertSeverity = (typeof COLD_CHAIN_ALERT_SEVERITY)[number];

export const COLD_CHAIN_ALERT_STATUS = [
  'open',
  'acknowledged',
  'resolved',
  'closed',
] as const;
export type ColdChainAlertStatus = (typeof COLD_CHAIN_ALERT_STATUS)[number];

export const COLD_CHAIN_ALERT_TYPE = [
  'temperature_excursion',
  'sensor_offline',
  'compliance_breach',
  'equipment_fault',
] as const;
export type ColdChainAlertType = (typeof COLD_CHAIN_ALERT_TYPE)[number];

/** An alert raised when cold chain conditions breach compliance rules. */
@Entity('cold_chain_alerts')
@Check(
  "CHK_cold_chain_alert_severity",
  "severity IN ('info','warning','critical')",
)
@Check(
  "CHK_cold_chain_alert_status",
  "status IN ('open','acknowledged','resolved','closed')",
)
@Check(
  "CHK_cold_chain_alert_type",
  "alert_type IN ('temperature_excursion','sensor_offline','compliance_breach','equipment_fault')",
)
@Index('IDX_cold_chain_alert_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_cold_chain_alert_org_severity', ['organization_id', 'severity'])
@Index('IDX_cold_chain_alert_shipment', ['organization_id', 'shipment_id'])
@Index('IDX_cold_chain_alert_asset', ['organization_id', 'asset_id'])
export class ColdChainAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 60 })
  alert_code: string;

  @Column({ type: 'varchar', length: 30 })
  alert_type: ColdChainAlertType;

  @Column({ type: 'varchar', length: 10, default: 'warning' })
  severity: ColdChainAlertSeverity;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: ColdChainAlertStatus;

  @Column('uuid', { nullable: true })
  asset_id: string | null;

  @Column('uuid', { nullable: true })
  shipment_id: string | null;

  @Column('uuid', { nullable: true })
  temperature_log_id: string | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  observed_temperature_c: number | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  expected_min_temperature_c: number | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  expected_max_temperature_c: number | null;

  @Column({ type: 'timestamp with time zone', nullable: true })
  started_at: Date | null;

  @Column({ type: 'timestamp with time zone', nullable: true })
  resolved_at: Date | null;

  @Column({ type: 'integer', default: 0 })
  duration_minutes: number;

  @Column({ type: 'text', default: '' })
  message: string;

  @Column({ type: 'text', default: '' })
  resolution_notes: string;

  @Column('uuid', { nullable: true })
  acknowledged_by: string | null;

  @Column({ type: 'timestamp with time zone', nullable: true })
  acknowledged_at: Date | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
