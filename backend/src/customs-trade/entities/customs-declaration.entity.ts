import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type DeclarationDirection = 'import' | 'export';
export type DeclarationStatus =
  | 'draft' | 'classified' | 'assessed' | 'screening'
  | 'held' | 'cleared' | 'rejected';

@Entity('customs_declarations')
@Index(['organizationId'])
@Index(['organizationId', 'declarationNumber'], { unique: true })
@Index(['organizationId', 'status'])
export class CustomsDeclaration {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'declaration_number', length: 60 })
  declarationNumber!: string;

  @Column({ type: 'varchar', length: 20 })
  direction!: DeclarationDirection;

  @Column({ name: 'port_code', length: 40 })
  portCode!: string;

  @Column({ name: 'counterparty_name', length: 250 })
  counterpartyName!: string;

  @Column({ name: 'counterparty_country', length: 80 })
  counterpartyCountry!: string;

  @Column('decimal', { name: 'invoice_value', precision: 16, scale: 2 })
  invoiceValue!: number;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  freight!: number;

  @Column('decimal', { precision: 14, scale: 2, default: 0 })
  insurance!: number;

  @Column({ length: 20, default: 'FOB' })
  incoterm!: string;

  @Column('decimal', { name: 'currency_rate', precision: 14, scale: 6, default: 1 })
  currencyRate!: number;

  @Column({ name: 'hs_code', length: 20 })
  hsCode!: string;

  @Column({ name: 'goods_description', type: 'text' })
  goodsDescription!: string;

  @Column('decimal', { precision: 14, scale: 3, default: 0 })
  quantity!: number;

  @Column({ length: 30, nullable: true })
  unit?: string | null;

  @Column({ name: 'origin_country', length: 80 })
  originCountry!: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: DeclarationStatus;

  @Column('decimal', { name: 'assessable_value', precision: 16, scale: 2, default: 0 })
  assessableValue!: number;

  @Column('decimal', { name: 'risk_score', precision: 5, scale: 2, default: 0 })
  riskScore!: number;

  @Column({ name: 'risk_band', length: 20, default: 'low' })
  riskBand!: string;

  @Column({ name: 'submitted_at', type: Date, nullable: true })
  submittedAt?: Date | null;

  @Column({ name: 'cleared_at', type: Date, nullable: true })
  clearedAt?: Date | null;

  @Column({ name: 'created_by', length: 100, nullable: true })
  createdBy?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
