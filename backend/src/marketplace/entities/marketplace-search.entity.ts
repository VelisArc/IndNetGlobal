import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum SearchType {
  PRODUCT = 'product',
  SUPPLIER = 'supplier',
  CATEGORY = 'category',
  KEYWORD = 'keyword',
  FILTERED = 'filtered',
}

@Entity('marketplace_searches')
@Index(['organization_id', 'created_at'])
@Index(['search_type', 'created_at'])
@Index(['query', 'created_at'])
export class MarketplaceSearchEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @Column({ type: 'varchar', length: 500 })
  query: string;

  @Column({
    type: 'enum',
    enum: SearchType,
    default: SearchType.KEYWORD,
  })
  search_type: SearchType;

  @Column({ type: 'jsonb', default: {} })
  filters: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  facets: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  results_count: number;

  @Column({ type: 'jsonb', default: {} })
  clicked_results: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  page_number: number;

  @Column({ type: 'int', default: 20 })
  page_size: number;

  @Column({ type: 'int', default: 0 })
  duration_ms: number;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;
}
