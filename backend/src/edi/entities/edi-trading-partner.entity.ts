import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { EdiInterchange } from './edi-interchange.entity';

export type EdiProtocol = 'AS2' | 'SFTP' | 'FTP' | 'HTTPS' | 'FILE' | 'EMAIL';
export type EdiStandard = 'X12' | 'EDIFACT' | 'TRADACOMS';
export type EdiPartnerRole = 'BUYER' | 'SELLER' | 'BOTH' | 'LOGISTICS' | 'BANK';
export type EdiPartnerStatus = 'ACTIVE' | 'INACTIVE' | 'PENDING' | 'SUSPENDED';

@Entity('edi_trading_partners')
@Index(['organization_id', 'partner_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'standard'])
export class EdiTradingPartner {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  organization_id!: string;

  @Column({ type: 'varchar', length: 80, unique: true })
  @Index({ unique: true })
  partner_id!: string;

  @Column({ type: 'varchar', length: 200 })
  partner_name!: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  gln?: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  duns?: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  vat_number?: string;

  @Column({
    type: 'enum',
    enum: ['BUYER', 'SELLER', 'BOTH', 'LOGISTICS', 'BANK'],
    default: 'BOTH',
  })
  role: EdiPartnerRole = 'BOTH';

  @Column({
    type: 'enum',
    enum: ['X12', 'EDIFACT', 'TRADACOMS'],
    default: 'X12',
  })
  standard: EdiStandard = 'X12';

  @Column({
    type: 'enum',
    enum: ['AS2', 'SFTP', 'FTP', 'HTTPS', 'FILE', 'EMAIL'],
    default: 'AS2',
  })
  protocol: EdiProtocol = 'AS2';

  @Column({ type: 'varchar', length: 200, nullable: true })
  host?: string;

  @Column({ type: 'int', nullable: true })
  port?: number;

  @Column({ type: 'varchar', length: 200, nullable: true })
  username?: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  encrypted_password?: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  as2_from?: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  as2_to?: string;

  @Column({ type: 'text', nullable: true })
  as2_certificate?: string;

  @Column({ type: 'text', nullable: true })
  as2_private_key?: string;

  @Column({ type: 'boolean', default: false })
  as2_mdn_requested!: boolean;

  @Column({ type: 'boolean', default: true })
  as2_mdn_signed!: boolean;

  @Column({ type: 'simple-json', nullable: true })
  mailbox?: Record<string, any>;

  @Column({
    type: 'enum',
    enum: ['ACTIVE', 'INACTIVE', 'PENDING', 'SUSPENDED'],
    default: 'ACTIVE',
  })
  status: EdiPartnerStatus = 'ACTIVE';

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @Column({ type: 'int', default: 0 })
  message_count!: number;

  @Column({ type: 'int', default: 0 })
  error_count!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @OneToMany(() => EdiInterchange, (interchange) => interchange.partner)
  interchanges?: EdiInterchange[];
}
