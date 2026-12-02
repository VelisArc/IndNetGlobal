import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('fx_conversions')
@Index('IDX_fx_conversions_org_created', ['organization_id', 'created_at'])
@Check('CHK_fx_conversions_positive', 'from_amount > 0 AND to_amount >= 0 AND rate_used > 0')
export class FxConversion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 3 })
  from_currency: string;

  @Column({ length: 3 })
  to_currency: string;

  @Column({ type: 'decimal', precision: 20, scale: 4 })
  from_amount: number;

  @Column({ type: 'decimal', precision: 20, scale: 4 })
  to_amount: number;

  @Column({ type: 'decimal', precision: 20, scale: 8 })
  rate_used: number;

  @Column({ length: 24, default: 'stored_rate' })
  rate_source: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @Column({ type: 'text', default: '' })
  note: string;

  @CreateDateColumn()
  created_at: Date;
}
