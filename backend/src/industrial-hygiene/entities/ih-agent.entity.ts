import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const IH_AGENT_TYPES = [
  'chemical',
  'physical_noise',
  'physical_vibration',
  'physical_thermal',
  'biological',
  'ergonomic',
  'dust',
  'respirable',
] as const;
export type IhAgentType = (typeof IH_AGENT_TYPES)[number];

export const IH_EXPOSURE_ROUTES = [
  'inhalation',
  'dermal',
  'ingestion',
  'injection',
] as const;
export type IhExposureRoute = (typeof IH_EXPOSURE_ROUTES)[number];

export const IH_AGENT_SOURCES = ['ACGIH', 'OSHA', 'EU', 'internal'] as const;
export type IhAgentSource = (typeof IH_AGENT_SOURCES)[number];

export const IH_UNITS = ['ppm', 'mg_m3', 'ug_m3', 'db_a', 'm_s2'] as const;
export type IhUnit = (typeof IH_UNITS)[number];

export const IH_AGENT_STATUSES = ['active', 'under_review', 'archived'] as const;
export type IhAgentStatus = (typeof IH_AGENT_STATUSES)[number];

/** A hazardous agent with its occupational exposure limits (TLV / PEL / OEL). */
@Entity('ih_agents')
@Check(
  'CHK_ih_agent_type',
  "agent_type IN ('chemical','physical_noise','physical_vibration','physical_thermal','biological','ergonomic','dust','respirable')",
)
@Check(
  'CHK_ih_agent_route',
  "exposure_route IN ('inhalation','dermal','ingestion','injection')",
)
@Check("CHK_ih_agent_source", "source IN ('ACGIH','OSHA','EU','internal')")
@Check(
  'CHK_ih_agent_unit',
  "unit IN ('ppm','mg_m3','ug_m3','db_a','m_s2')",
)
@Check(
  'CHK_ih_agent_status',
  "status IN ('active','under_review','archived')",
)
@Check(
  'CHK_ih_agent_limits',
  'tlv_twa >= 0 AND tlv_stel >= 0 AND tlv_ceiling >= 0 AND oel_limit >= 0',
)
@Index('UQ_ih_agent_code', ['organization_id', 'code'], { unique: true })
@Index('IDX_ih_agent_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_ih_agent_org_type', ['organization_id', 'agent_type'])
@Index('IDX_ih_agent_org_source', ['organization_id', 'source'])
export class IhAgent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  code: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 40, default: '' })
  cas_number: string;

  @Column({ type: 'varchar', length: 20, default: 'chemical' })
  agent_type: IhAgentType;

  @Column({ type: 'varchar', length: 12, default: 'inhalation' })
  exposure_route: IhExposureRoute;

  /** 8-hour time-weighted average limit (ACGIH TLV-TWA). */
  @Column({ type: 'decimal', precision: 14, scale: 4, default: 0 })
  tlv_twa: number;

  /** Short-term exposure limit (15-minute TWA). */
  @Column({ type: 'decimal', precision: 14, scale: 4, default: 0 })
  tlv_stel: number;

  /** Ceiling concentration that must never be exceeded. */
  @Column({ type: 'decimal', precision: 14, scale: 4, default: 0 })
  tlv_ceiling: number;

  /** Jurisdiction-specific legal limit (OSHA PEL / EU OEL). */
  @Column({ type: 'decimal', precision: 14, scale: 4, default: 0 })
  oel_limit: number;

  @Column({ type: 'varchar', length: 12, default: 'ppm' })
  unit: IhUnit;

  @Column({ type: 'boolean', default: false })
  is_carcinogen: boolean;

  @Column({ type: 'boolean', default: false })
  is_sensitizer: boolean;

  /** Skin notation: absorption through skin contributes to total exposure. */
  @Column({ type: 'boolean', default: false })
  skin_notation: boolean;

  @Column({ type: 'varchar', length: 12, default: 'ACGIH' })
  source: IhAgentSource;

  @Column({ type: 'text', default: '' })
  synopsis: string;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: IhAgentStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}