import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { SearchIndex } from './search-index.entity';

export enum SynonymType {
  ONE_WAY = 'one_way',
  TWO_WAY = 'two_way',
  CORRECTION = 'correction',
  PLACEHOLDER = 'placeholder',
}

@Entity('search_synonyms')
@Index(['organizationId', 'indexId', 'input'], { unique: true })
@Index(['organizationId', 'type'])
@Index(['organizationId', 'isActive'])
export class SearchSynonym {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 500 })
  input: string;

  @Column({ type: 'jsonb' })
  synonyms: string[];

  @Column({
    type: 'enum',
    enum: SynonymType,
    default: SynonymType.TWO_WAY,
  })
  type: SynonymType;

  @Column({ nullable: true })
  indexId: string;

  @ManyToOne(() => SearchIndex, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'index_id' })
  index: SearchIndex;

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ nullable: true })
  expiresAt: Date;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column({ nullable: true })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @Column({ nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}