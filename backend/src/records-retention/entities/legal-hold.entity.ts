import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const LEGAL_HOLD_STATUSES = ['active', 'released'] as const;
export type LegalHoldStatus = (typeof LEGAL_HOLD_STATUSES)[number];

/** A litigation or investigation hold suspending disposal of linked records. */
@Entity('legal_holds')
@Check('CHK_legal_hold_status', "status IN ('active','released')")
@Index('UQ_legal_hold_number', ['organization_id', 'hold_number'], {
  unique: true,
})
@Index('IDX_legal_hold_org_status', ['organization_id', 'status', 'issued_on'])
export class LegalHold {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  hold_number: string;

  @Column({ length: 240 })
  matter: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 16, default: 'active' })
  status: LegalHoldStatus;

  @Column({ type: Date })
  issued_on: string;

  @Column({ type: Date, nullable: true })
  released_on: string | null;

  @Column('uuid', { nullable: true })
  issued_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
