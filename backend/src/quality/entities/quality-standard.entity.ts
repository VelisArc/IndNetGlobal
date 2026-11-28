import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';

export enum QualityStandardType {
  ISO = 'iso',
  ASTM = 'astm',
  DIN = 'din',
  JIS = 'jis',
  BS = 'bs',
  ANSI = 'ansi',
  IEC = 'iec',
  INTERNAL = 'internal',
  CUSTOMER = 'customer',
  REGULATORY = 'regulatory',
  INDUSTRY = 'industry',
  OTHER = 'other',
}

export enum InspectionMethod {
  VISUAL = 'visual',
  DIMENSIONAL = 'dimensional',
  FUNCTIONAL = 'functional',
  DESTRUCTIVE = 'destructive',
  NON_DESTRUCTIVE = 'non_destructive',
  CHEMICAL = 'chemical',
  MECHANICAL = 'mechanical',
  ELECTRICAL = 'electrical',
  ENVIRONMENTAL = 'environmental',
  DOCUMENTATION = 'documentation',
}

@Entity('quality_standards')
@Index(['organization_id', 'code'], { unique: true })
@Index(['organization_id', 'type'])
@Index(['organization_id', 'is_active'])
export class QualityStandard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: QualityStandardType,
    default: QualityStandardType.INTERNAL,
  })
  type: QualityStandardType;

  @Column({ type: 'varchar', length: 100, nullable: true })
  version: string;

  @Column({ type: 'date', nullable: true })
  effective_date: Date;

  @Column({ type: 'date', nullable: true })
  expiry_date: Date;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_mandatory: boolean;

  @Column({ type: 'jsonb', nullable: true })
  requirements: Array<{
    clause: string;
    description: string;
    inspection_method: InspectionMethod;
    acceptance_criteria: string;
    sampling_plan?: string;
    aql?: number;
  }>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  customer_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  customer_name: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}