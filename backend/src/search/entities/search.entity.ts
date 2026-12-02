import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('search_synonyms')
@Index(['term'])
export class SearchSynonym {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 200 })
  term: string;

  @Column({ type: 'simple-json' })
  synonyms: string[];

  @Column({ length: 50, default: 'global' })
  scope: string; // global, industry, org

  @Column({ length: 100, nullable: true })
  industry: string;

  @Column({ nullable: true })
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('search_history')
@Index(['organization_id', 'user_id'])
@Index(['query'])
export class SearchHistory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Anonymous public searches have no organisation; this must be nullable or
  // every `GET /public/search` request fails with a NOT NULL violation;
  @Column({ nullable: true })
  organization_id: string | null;

  @Column({ nullable: true })
  user_id: string;

  @Column({ length: 500 })
  query: string;

  @Column({ default: 0 })
  result_count: number;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('search_saved')
@Index(['organization_id', 'user_id'])
export class SavedSearch {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  user_id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'simple-json', default: '{}' })
  query: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;
}

