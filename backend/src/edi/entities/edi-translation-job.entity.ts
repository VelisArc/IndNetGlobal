import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type EdiTranslationDirection = 'EDI_TO_DOMAIN' | 'DOMAIN_TO_EDI';
export type EdiTranslationStatus =
  | 'QUEUED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'FAILED'
  | 'REJECTED';

@Entity('edi_translation_jobs')
@Index(['organization_id', 'direction'])
@Index(['organization_id', 'status'])
@Index(['transaction_set_id'])
export class EdiTranslationJob {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  organization_id!: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  transaction_set_id?: string;

  @Column({
    type: 'enum',
    enum: ['EDI_TO_DOMAIN', 'DOMAIN_TO_EDI'],
  })
  direction: EdiTranslationDirection = 'EDI_TO_DOMAIN';

  @Column({ type: 'varchar', length: 200 })
  source_entity_type!: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  source_entity_id?: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  target_entity_type?: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  target_entity_id?: string;

  @Column({
    type: 'enum',
    enum: ['QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED', 'REJECTED'],
    default: 'QUEUED',
  })
  status: EdiTranslationStatus = 'QUEUED';

  @Column({ type: 'simple-json', nullable: true })
  input_data?: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  output_data?: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  mapping_applied?: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  error_message?: string;

  @Column({ type: 'int', default: 0 })
  attempt_count!: number;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;
}
