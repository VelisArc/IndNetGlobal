import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type CloseStatus = 'open' | 'closing' | 'closed' | 'locked';

/** A financial close period with its lifecycle state. */
@Entity('close_periods')
@Index(['organizationId'])
@Index(['organizationId', 'period'], { unique: true })
@Index(['organizationId', 'status'])
export class ClosePeriod {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'fiscal_year', type: 'int' })
  fiscalYear!: number;

  @Column({ length: 7 })
  period!: string; // YYYY-MM

  @Column({ type: Date, name: 'start_date' })
  startDate!: string;

  @Column({ type: Date, name: 'end_date' })
  endDate!: string;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status!: CloseStatus;

  @Column({ name: 'closed_at', type: Date, nullable: true })
  closedAt?: Date | null;

  @Column({ name: 'closed_by', length: 100, nullable: true })
  closedBy?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
