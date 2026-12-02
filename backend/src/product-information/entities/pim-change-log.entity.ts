import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Immutable before/after record for every governed product field change. */
@Entity('pim_change_logs')
@Index('IDX_pim_change_product', ['organization_id', 'product_id', 'created_at'])
export class PimChangeLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  product_id: string;

  @Column({ length: 40 })
  action: string;

  @Column({ length: 80 })
  field: string;

  @Column({ type: 'text', nullable: true })
  old_value: string | null;

  @Column({ type: 'text', nullable: true })
  new_value: string | null;

  @Column('uuid', { nullable: true })
  actor_user_id: string | null;

  @CreateDateColumn()
  created_at: Date;
}
