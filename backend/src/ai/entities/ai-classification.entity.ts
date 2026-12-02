import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export type AiClassificationLabel = 'spam' | 'ham' | 'lead' | 'support' | 'complaint' | 'inquiry' | 'fraud' | 'safe';
export type AiClassificationModel = 'rule' | 'ml' | 'llm';

@Entity('ai_classifications')
@Index(['organization_id', 'label'])
@Index(['organization_id', 'created_at'])
export class AiClassification {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id!: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization?: Organization;

  @Column({ type: 'varchar', length: 200 })
  source_type!: string;

  @Column({ type: 'uuid' })
  @Index()
  source_id!: string;

  @Column({ type: 'varchar', length: 50 })
  label: AiClassificationLabel = 'safe';

  @Column({ type: 'float', default: 0 })
  confidence!: number;

  @Column({ type: 'varchar', length: 30 })
  model: AiClassificationModel = 'rule';

  @Column({ type: 'simple-json', nullable: true })
  features?: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  reason?: string;

  @Column({ type: 'uuid', nullable: true })
  reviewed_by?: string;

  @Column({ type: 'text', nullable: true })
  review_note?: string;

  @CreateDateColumn()
  created_at!: Date;
}
