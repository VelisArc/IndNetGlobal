import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export const EdiMappingStatus = {
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  DRAFT: 'draft',
} as const;
export type EdiMappingStatus = (typeof EdiMappingStatus)[keyof typeof EdiMappingStatus];

@Entity('edi_mappings')
@Index(['organizationId', 'transactionType', 'status'])
@Index(['organizationId', 'direction'])
export class EdiMapping {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id' })
  organizationId!: string;

  @Column({ name: 'mapping_name' })
  mappingName!: string;

  @Column({ name: 'direction', length: 10 })
  direction!: 'inbound' | 'outbound';

  @Column({ name: 'transaction_type', length: 10 })
  transactionType!: string;

  @Column({ name: 'source_protocol', length: 20 })
  sourceProtocol!: string;

  @Column('simple-json', { nullable: true })
  sourceSchema?: Record<string, any> | null;

  @Column('simple-json', { nullable: true })
  targetSchema?: Record<string, any> | null;

  @Column('simple-json')
  fieldMappings!: Array<{
    sourceField: string;
    targetField: string;
    transform?: string;
    defaultValue?: string;
    required: boolean;
  }>;

  @Column({ name: 'description', type: 'text', nullable: true })
  description?: string | null;

  @Column('simple-enum', {
    enum: ['active', 'inactive', 'draft'],
    default: 'draft',
  })
  status!: EdiMappingStatus;

  @Column({ name: 'created_by' })
  createdBy!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
