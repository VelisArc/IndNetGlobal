import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const ATTRIBUTE_DATA_TYPES = [
  'text',
  'number',
  'boolean',
  'enum',
  'date',
  'url',
] as const;
export type AttributeDataType = (typeof ATTRIBUTE_DATA_TYPES)[number];

export const ATTRIBUTE_STATUSES = ['draft', 'active', 'archived'] as const;
export type AttributeStatus = (typeof ATTRIBUTE_STATUSES)[number];

/** Governed attribute contract used to validate every PIM product record. */
@Entity('pim_attribute_definitions')
@Check(
  'CHK_pim_attribute_type',
  "data_type IN ('text','number','boolean','enum','date','url')",
)
@Check('CHK_pim_attribute_status', "status IN ('draft','active','archived')")
@Index('UQ_pim_attribute_code', ['organization_id', 'code'], { unique: true })
@Index('IDX_pim_attribute_org_status', ['organization_id', 'status'])
export class PimAttributeDefinition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  code: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 20, default: 'text' })
  data_type: AttributeDataType;

  @Column({ type: 'boolean', default: false })
  required: boolean;

  @Column({ length: 30, default: '' })
  unit: string;

  @Column({ type: 'simple-json', nullable: true })
  allowed_values: string[] | null;

  @Column({ length: 240, default: '' })
  validation_regex: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, nullable: true })
  min_value: number | null;

  @Column({ type: 'decimal', precision: 18, scale: 4, nullable: true })
  max_value: number | null;

  @Column({ type: 'varchar', length: 16, default: 'draft' })
  status: AttributeStatus;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
