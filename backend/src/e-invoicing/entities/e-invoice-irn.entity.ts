import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const IRN_STATUS = ['pending', 'success', 'failed'] as const;
export type IrnStatus = (typeof IRN_STATUS)[number];

@Entity('e_invoice_irns')
@Check(
  "CHK_e_invoice_irn_status",
  "status IN ('pending','success','failed')",
)
@Index('UQ_e_invoice_irn_hash', ['organization_id', 'irn_hash'], {
  unique: true,
})
@Index('IDX_e_invoice_irn_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_e_invoice_irn_invoice', ['e_invoice_id'])
export class EinvoiceIrn {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  e_invoice_id: string;

  @Column({ length: 64 })
  irn_hash: string;

  @Column({ length: 64, nullable: true })
  irn: string | null;

  @Column({ type: 'varchar', length: 24, default: 'pending' })
  status: IrnStatus;

  @Column({ type: 'text', default: '' })
  ack_number: string;

  @Column({ type: 'text', default: '' })
  ack_date: string;

  @Column({ type: 'text', default: '' })
  error_code: string;

  @Column({ type: 'text', default: '' })
  error_message: string;

  @Column({ type: 'simple-json', default: '{}' })
  response_payload: Record<string, unknown>;

  @Column({ type: 'text', default: '' })
  qr_code: string;

  @Column({ type: 'simple-json', default: '{}' })
  qr_code_payload: Record<string, unknown>;

  @Column({ nullable: true })
  generated_at: Date | null;

  @Column({ default: 0 })
  retry_count: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
