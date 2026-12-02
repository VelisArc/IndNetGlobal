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
import { EmbeddingModelEntity } from './embedding-model.entity';
import { VectorContentType } from './vector-search.entity';

export enum IndexType {
  HNSW = 'hnsw',
  IVF = 'ivf',
  IVF_PQ = 'ivf_pq',
  FLAT = 'flat',
  ANNOY = 'annoy',
  FAISS = 'faiss',
  PGVECTOR = 'pgvector',
  CUSTOM = 'custom',
}

export enum IndexStatus {
  BUILDING = 'building',
  READY = 'ready',
  UPDATING = 'updating',
  ERROR = 'error',
  DELETED = 'deleted',
}

export enum IndexMetric {
  COSINE = 'cosine',
  EUCLIDEAN = 'euclidean',
  DOT_PRODUCT = 'dot_product',
  MANHATTAN = 'manhattan',
}

@Entity('vector_indexes')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'contentType'])
export class VectorIndexEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  embeddingModelId: string;

  @ManyToOne(() => EmbeddingModelEntity)
  @JoinColumn({ name: 'embedding_model_id' })
  embeddingModel: EmbeddingModelEntity;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  /**
   * The kind of content this index holds.
   *
   * The value is constrained to `VectorContentType` because an index is
   * built over exactly one content type: a free-form string here allowed
   * an index to be created for a type that no document ever carries, and
   * the rebuild scheduler then compared the index against a document count
   * that could never match.
   */
  @Column({ type: 'varchar', length: 50 })
  contentType: VectorContentType;

  @Column({ type: 'varchar', length: 20, default: 'hnsw' })
  indexType: IndexType;

  @Column({ type: 'varchar', length: 20, default: 'cosine' })
  metric: IndexMetric;

  @Column({ type: 'int', default: 16 })
  m: number;

  @Column({ type: 'int', default: 200 })
  efConstruction: number;

  @Column({ type: 'int', default: 100 })
  efSearch: number;

  @Column({ type: 'int', nullable: true })
  nlist: number;

  @Column({ type: 'int', nullable: true })
  nprobe: number;

  @Column({ type: 'int', nullable: true })
  mPq: number;

  @Column({ type: 'int', nullable: true })
  nbBits: number;

  @Column({ type: 'varchar', length: 20, default: 'building' })
  status: IndexStatus;

  @Column({ type: 'bigint', default: 0 })
  vectorCount: number;

  @Column({ type: 'bigint', default: 0 })
  indexSizeBytes: number;

  @Column({ type: 'float', nullable: true })
  buildTimeMs: number;

  @Column({ type: 'float', nullable: true })
  avgSearchTimeMs: number;

  @Column({ type: 'float', nullable: true })
  recallAt10: number;

  @Column({ type: 'float', nullable: true })
  recallAt100: number;

  @Column({ type: 'simple-json', nullable: true })
  config: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'boolean', default: false })
  isDefault: boolean;

  @Column({ type: 'simple-json', nullable: true })
  filterableFields: string[];

  @Column({ type: 'simple-json', nullable: true })
  sortableFields: string[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  lastBuiltAt: Date;

  @Column({ type: Date, nullable: true })
  lastOptimizedAt: Date;
}