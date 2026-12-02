import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const TEST_TYPES = [
  'ista_3a',
  'ista_6_fedex',
  'ista_1a',
  'drop',
  'vibration',
  'compression',
  'water_resistance',
  'temperature',
] as const;
export type PackagingTestType = (typeof TEST_TYPES)[number];

export const TEST_RESULTS = ['pass', 'fail', 'conditional'] as const;
export type PackagingTestResult = (typeof TEST_RESULTS)[number];

/** A distribution or transit test executed against a packaging specification. */
@Entity('pk_tests')
@Check(
  'CHK_pk_test_type',
  "test_type IN ('ista_3a','ista_6_fedex','ista_1a','drop','vibration','compression','water_resistance','temperature')",
)
@Check(
  'CHK_pk_test_result',
  "result IN ('pass','fail','conditional')",
)
@Check('CHK_pk_test_values', 'measured_value >= 0 AND threshold >= 0')
@Index('UQ_pk_test_number', ['organization_id', 'test_number'], { unique: true })
@Index('IDX_pk_test_org_spec', ['organization_id', 'spec_id', 'test_date'])
@Index('IDX_pk_test_org_result', ['organization_id', 'result', 'test_type'])
@Index('IDX_pk_test_org_retest', ['organization_id', 'retest_of'])
export class PackagingTest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  /** Server-generated business key: PKG-YYYYMMDD-NNNN. */
  @Column({ length: 40 })
  test_number: string;

  @Column('uuid')
  spec_id: string;

  @Column({ type: 'varchar', length: 20, default: 'ista_3a' })
  test_type: PackagingTestType;

  @Column({ length: 120, default: '' })
  standard: string;

  @Column({ type: Date })
  test_date: string;

  @Column({ type: 'varchar', length: 12, default: 'pass' })
  result: PackagingTestResult;

  @Column({ type: 'decimal', precision: 14, scale: 4, default: 0 })
  measured_value: number;

  @Column({ type: 'decimal', precision: 14, scale: 4, default: 0 })
  threshold: number;

  @Column({ length: 20, default: '' })
  unit: string;

  @Column({ length: 200, default: '' })
  lab: string;

  @Column({ length: 200, default: '' })
  technician: string;

  /** Parent test id when this run re-tests an earlier failure. */
  @Column('uuid', { nullable: true })
  retest_of: string | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
