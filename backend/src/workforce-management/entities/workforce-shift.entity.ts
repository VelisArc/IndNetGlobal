import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type ShiftStatus = 'planned' | 'published' | 'completed' | 'cancelled';

@Entity('workforce_shifts')
@Index(['organizationId'])
@Index(['organizationId', 'employeeId'])
@Index(['organizationId', 'shiftDate'])
export class WorkforceShift {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'employee_id' })
  employeeId!: string;

  @Column({ name: 'shift_date', type: Date })
  shiftDate!: string;

  @Column({ name: 'planned_start', type: Date, nullable: true })
  plannedStart?: Date | null;

  @Column({ name: 'planned_end', type: Date, nullable: true })
  plannedEnd?: Date | null;

  @Column({ name: 'break_minutes', default: 0 })
  breakMinutes!: number;

  @Column({ length: 120, nullable: true })
  location?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'planned' })
  status!: ShiftStatus;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
