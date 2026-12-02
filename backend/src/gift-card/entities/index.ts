import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type ProgramType = 'gift_card' | 'voucher';
export type ProgramStatus = 'draft' | 'active' | 'suspended' | 'closed';
export type CardStatus =
  | 'issued'
  | 'active'
  | 'redeemed'
  | 'expired'
  | 'void'
  | 'frozen';
export type CardTxType =
  | 'issue'
  | 'activate'
  | 'redeem'
  | 'topup'
  | 'freeze'
  | 'unfreeze'
  | 'void'
  | 'expire';

/** A governed stored-value programme (gift cards or vouchers). */
@Entity('gift_card_programs')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'status'])
export class GiftCardProgram {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ type: 'varchar', length: 20, default: 'gift_card' })
  type!: ProgramType;

  @Column({ length: 10, default: 'USD' })
  currency!: string;

  @Column({ name: 'default_denomination', type: 'decimal', precision: 12, scale: 2, default: 0 })
  defaultDenomination!: number;

  @Column({ name: 'expiry_months', default: 24 })
  expiryMonths!: number;

  @Column({ name: 'allow_partial', default: true })
  allowPartial!: boolean;

  @Column({ name: 'allow_topup', default: false })
  allowTopup!: boolean;

  @Column({ name: 'max_per_customer', default: 0 })
  maxPerCustomer!: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: ProgramStatus;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** An issued instrument with a unique code and a stored-value balance. */
@Entity('gift_cards')
@Index(['organizationId'])
@Index(['organizationId', 'programId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'issuedTo'])
@Index(['organizationId', 'code'], { unique: true })
export class GiftCard {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'program_id', type: 'uuid' })
  programId!: string;

  @Column({ length: 64 })
  code!: string;

  @Column({ type: 'varchar', length: 20, default: 'issued' })
  status!: CardStatus;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  balance!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  denomination!: number;

  @Column({ length: 10, default: 'USD' })
  currency!: string;

  @Column({ name: 'issued_to', length: 100, nullable: true })
  issuedTo?: string | null;

  @Column({ name: 'issued_to_name', length: 200, nullable: true })
  issuedToName?: string | null;

  @Column({ name: 'expires_at', type: Date, nullable: true })
  expiresAt?: Date | null;

  @Column({ name: 'activated_at', type: Date, nullable: true })
  activatedAt?: Date | null;

  @Column({ name: 'redeemed_at', type: Date, nullable: true })
  redeemedAt?: Date | null;

  @Column({ name: 'voided_at', type: Date, nullable: true })
  voidedAt?: Date | null;

  @Column({ name: 'void_reason', type: 'text', nullable: true })
  voidReason?: string | null;

  @Column({ type: 'int', default: 1 })
  version!: number;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Append-only stored-value ledger; one row per balance-affecting action. */
@Entity('gift_card_transactions')
@Index(['organizationId'])
@Index(['organizationId', 'giftCardId'])
@Index(['organizationId', 'createdAt'])
export class GiftCardTransaction {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'gift_card_id', type: 'uuid' })
  giftCardId!: string;

  @Column({ type: 'varchar', length: 20 })
  type!: CardTxType;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  amount!: number;

  @Column({ name: 'balance_after', type: 'decimal', precision: 12, scale: 2, default: 0 })
  balanceAfter!: number;

  @Column({ length: 120, nullable: true })
  reference?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @Column({ type: 'text', nullable: true })
  note?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
