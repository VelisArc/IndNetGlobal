import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { BiDataset } from './bi-dataset.entity';

/**
 * One materialized row of a BI dataset.
 *
 * Datasets are virtual by default: a refresh reads the configured source,
 * applies the dataset transformations and writes the result here. The stored
 * rows are what the custom-function engine and the report engine read back,
 * so a dashboard never has to reach the external source twice.
 *
 * Every row carries its own `organization_id`; reads and writes are always
 * filtered by it so one tenant can never read another tenant's data.
 */
@Entity('bi_dataset_records')
@Index(['organization_id', 'dataset_id'])
@Index(['organization_id', 'dataset_id', 'row_key'], { unique: true })
export class BiDatasetRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  dataset_id: string;

  @ManyToOne(() => BiDataset)
  @JoinColumn({ name: 'dataset_id' })
  dataset: BiDataset;

  /**
   * Stable identity of the source row. It is the SHA-256 digest of the
   * incremental key fields (or of the whole row when no key is configured),
   * which makes refreshes idempotent.
   */
  @Column({ length: 64 })
  row_key: string;

  /** The key field values the row key was derived from. */
  @Column({ type: 'simple-json', nullable: true })
  source_key: Record<string, any>;

  /** The transformed row exactly as it is served to dashboards and reports. */
  @Column({ type: 'simple-json' })
  payload: Record<string, any>;

  /** Digest of the payload, used to detect changed rows during a refresh. */
  @Column({ length: 64 })
  row_hash: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
