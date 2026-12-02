import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

/** Dimensions a unit of measure may belong to. */
export const UOM_DIMENSIONS = [
  'mass',
  'volume',
  'length',
  'count',
  'time',
  'area',
  'energy',
  'pressure',
] as const;
export type UomDimension = (typeof UOM_DIMENSIONS)[number];

/** Lifecycle of a tenant-defined unit. */
export const UOM_STATUSES = ['active', 'inactive'] as const;
export type UomStatus = (typeof UOM_STATUSES)[number];

/**
 * A tenant unit of measure.
 *
 * The platform ships a standard catalog (kg, litre, metre, piece, ...) but a
 * tenant that trades in "BUNDLE" or "ROLL" needs its own unit. A tenant unit
 * always declares the dimension it belongs to and the factor that converts
 * one of it into the dimension's canonical base unit, so the same conversion
 * engine serves both the standard catalog and tenant extensions.
 */
@Entity('uom_units')
@Check(
  'CHK_uom_unit_dimension',
  `dimension IN (${UOM_DIMENSIONS.map((d) => `'${d}'`).join(',')})`,
)
@Check('CHK_uom_unit_status', `status IN (${UOM_STATUSES.map((s) => `'${s}'`).join(',')})`)
@Index('IDX_uom_unit_org_dimension', ['organization_id', 'dimension'])
@Index('IDX_uom_unit_org_status', ['organization_id', 'status'])
@Unique('UQ_uom_unit_org_code', ['organization_id', 'code'])
export class UomUnit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  /** Short machine code, e.g. "kg", "roll", "bdl". Unique per tenant. */
  @Column({ type: 'varchar', length: 20 })
  code: string;

  /** Human readable label, e.g. "Kilogram", "Roll". */
  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 20 })
  dimension: UomDimension;

  /**
   * Multiplier that converts one unit into the dimension's canonical base
   * unit (gram, millilitre, millimetre, piece, second, square metre,
   * kilojoule, pascal).
   */
  @Column({ type: 'decimal', precision: 20, scale: 10, default: 1 })
  factor: number;

  /**
   * For a packaged unit: how many base units one of it contains.
   * A "box of 12" declares 12 against the `count` dimension.
   */
  @Column({ type: 'decimal', precision: 20, scale: 6, nullable: true })
  pack_size: number | null;

  /** When set, this unit is a pack of the referenced base unit. */
  @Column({ type: 'uuid', nullable: true })
  pack_base_unit_id: string | null;

  /** Alternate codes that resolve to this unit. */
  @Column({ type: 'simple-json', nullable: true })
  aliases: string[] | null;

  /** Decimal places applied when a quantity is expressed in this unit. */
  @Column({ type: 'int', default: 6 })
  decimals: number;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status: UomStatus;

  /** True when the unit comes from the platform standard catalog. */
  @Column({ type: 'boolean', default: false })
  is_standard: boolean;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description: string | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * A conversion rule between two tenant units.
 *
 * Rules override the catalogue factor for a specific pair, which is how a
 * tenant models a non-standard pack ("1 crate = 18 kg") that cannot be
 * expressed as a dimension factor alone.
 */
@Entity('uom_conversions')
@Index('IDX_uom_conversion_org_from_to', ['organization_id', 'from_unit_id', 'to_unit_id'])
@Unique('UQ_uom_conversion_pair', ['organization_id', 'from_unit_id', 'to_unit_id'])
export class UomConversion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @Column({ type: 'uuid' })
  from_unit_id: string;

  @Column({ type: 'uuid' })
  to_unit_id: string;

  /** Multiplier applied to a quantity expressed in `from_unit_id`. */
  @Column({ type: 'decimal', precision: 20, scale: 10 })
  factor: number;

  /**
   * Why the rule exists — a bulk-order agreement, a supplier catalogue or
   * a packing standard.
   */
  @Column({ type: 'varchar', length: 300, nullable: true })
  rationale: string | null;

  /** Optional validity window; a rule may apply only from a given date. */
  @Column({ type: Date, nullable: true })
  effective_from: Date | null;

  @Column({ type: Date, nullable: true })
  effective_to: Date | null;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * A quantity normalisation record.
 *
 * Every conversion performed through the API writes one row so the platform
 * can explain how a historical figure was derived and reproduce it later.
 */
@Entity('uom_normalisations')
@Index('IDX_uom_normalisation_org_created', ['organization_id', 'created_at'])
export class UomNormalisation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @Column({ type: 'varchar', length: 20 })
  from_unit: string;

  @Column({ type: 'varchar', length: 20 })
  to_unit: string;

  @Column({ type: 'decimal', precision: 20, scale: 6 })
  source_quantity: number;

  @Column({ type: 'decimal', precision: 20, scale: 6 })
  converted_quantity: number;

  @Column({ type: 'decimal', precision: 20, scale: 10 })
  applied_factor: number;

  /** Which rule produced the conversion: "catalog", "tenant" or "pack". */
  @Column({ type: 'varchar', length: 20, default: 'catalog' })
  source: string;

  /** The domain object the conversion was performed for. */
  @Column({ type: 'varchar', length: 60, nullable: true })
  context_type: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  context_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  actor_user_id: string | null;

  @CreateDateColumn()
  created_at: Date;
}
