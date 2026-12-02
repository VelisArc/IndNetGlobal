import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export type ContractStatus = 'draft' | 'active' | 'expired' | 'terminated' | 'renewed';
export type ContractType = 'supplier' | 'customer' | 'service' | 'partnership' | 'nda' | 'other';

@Entity('contracts')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
@Index(['expires_at'])
export class Contract {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id!: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  counterparty_org_id?: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by?: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator?: User;

  @Column({ type: 'varchar', length: 300 })
  title!: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ type: 'varchar', length: 30 })
  type: ContractType = 'other';

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: ContractStatus = 'draft';

  @Column({ type: 'text', nullable: true })
  content?: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  file_url?: string;

  @Column({ type: Date, nullable: true })
  starts_at?: Date;

  @Column({ type: Date, nullable: true })
  expires_at?: Date;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  value!: number;

  @Column({ type: 'varchar', length: 10, default: 'INR' })
  currency!: string;

  @Column({ type: 'simple-array', nullable: true })
  tags?: string[];

  @Column({ type: 'simple-json', nullable: true })
  meta?: Record<string, any>;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
