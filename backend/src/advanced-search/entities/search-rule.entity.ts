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

export enum SearchRuleType {
  BOOST = 'boost',
  BURY = 'bury',
  PIN = 'pin',
  HIDE = 'hide',
  REDIRECT = 'redirect',
  FILTER = 'filter',
  FACET = 'facet',
  SORT = 'sort',
  SYNONYM = 'synonym',
  REPLACEMENT = 'replacement',
  QUERY_REWRITE = 'query_rewrite',
  CUSTOM = 'custom',
}

export enum SearchRuleConditionType {
  QUERY_MATCHES = 'query_matches',
  QUERY_CONTAINS = 'query_contains',
  QUERY_STARTS_WITH = 'query_starts_with',
  QUERY_ENDS_WITH = 'query_ends_with',
  QUERY_REGEX = 'query_regex',
  USER_SEGMENT = 'user_segment',
  USER_ROLE = 'user_role',
  GEO_LOCATION = 'geo_location',
  DEVICE_TYPE = 'device_type',
  TIME_OF_DAY = 'time_of_day',
  DATE_RANGE = 'date_range',
  CATEGORY = 'category',
  BRAND = 'brand',
  PRICE_RANGE = 'price_range',
  IN_STOCK = 'in_stock',
  CUSTOM = 'custom',
}

export enum SearchRuleActionType {
  BOOST_RESULTS = 'boost_results',
  BURY_RESULTS = 'bury_results',
  PIN_RESULTS = 'pin_results',
  HIDE_RESULTS = 'hide_results',
  REDIRECT_TO = 'redirect_to',
  ADD_FILTER = 'add_filter',
  REMOVE_FILTER = 'remove_filter',
  SET_FACET = 'set_facet',
  SET_SORT = 'set_sort',
  REWRITE_QUERY = 'rewrite_query',
  ADD_SYNONYM = 'add_synonym',
  CUSTOM = 'custom',
}

@Entity('search_rules')
@Index(['organizationId', 'indexId', 'priority'])
@Index(['organizationId', 'isActive'])
@Index(['organizationId', 'type'])
export class SearchRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: SearchRuleType,
  })
  type: SearchRuleType;

  @Column({ nullable: true })
  indexId: string;

  @ManyToOne(() => SearchIndex, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'index_id' })
  index: SearchIndex;

  @Column({ type: 'jsonb' })
  conditions: Record<string, any>[];

  @Column({ type: 'jsonb' })
  actions: Record<string, any>[];

  @Column({ default: 0 })
  priority: number;

  @Column({ default: true })
  isActive: boolean;

  @Column({ nullable: true })
  validFrom: Date;

  @Column({ nullable: true })
  validTo: Date;

  @Column({ type: 'jsonb', default: {} })
  schedule: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ default: 0 })
  matchCount: number;

  @Column({ nullable: true })
  lastMatchedAt: Date;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column()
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