import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const DRILL_STATUSES = ['scheduled', 'completed', 'failed'] as const;
export type DrillStatus = (typeof DRILL_STATUSES)[number];

@Entity('mock_drill')
@Check('CHK_mock_drill_status', "status IN ('scheduled','completed','failed')")
@Index('UQ_mock_drill_number', ['organization_id', 'drill_number'], {
  unique: true,
})
@Index('IDX_mock_drill_org_status', ['organization_id', 'status', 'created_at'])
export class MockDrill {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  drill_number: string;

  @Column('uuid', { nullable: true })
  case_id: string | null;

  @Column({ length: 120 })
  product_sku: string;

  @Column({ default: 0 })
  target_minutes: number;

  @Column({ default: 0 })
  actual_minutes: number;

  @Column({ default: 0 })
  lots_traced: number;

  @Column({ type: 'simple-json', default: '[]' })
  findings: string[];

  @Column({ type: 'varchar', length: 16, default: 'scheduled' })
  status: DrillStatus;

  @Column({ type: 'int', default: 0 })
  score: number;

  @Column({ length: 2, default: 'D' })
  grade: string;

  @Column('uuid', { nullable: true })
  performed_by: string | null;

  @Column({ nullable: true })
  performed_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
